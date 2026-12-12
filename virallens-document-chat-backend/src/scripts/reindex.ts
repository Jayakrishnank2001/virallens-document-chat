
import "dotenv/config";

import mongoose, { Types } from "mongoose";
import DocumentModel from "../models/document.model.js";
import { ChunksService } from "../services/chunks.service.js";
import { GridFsService } from "../services/gridfs.service.js";
import { PdfTextService } from "../services/pdf-text.service.js";
import { vectorIndexService } from "../services/vector-index.service.js";

async function main(): Promise<void> {
    const args = process.argv.slice(2);
    const dryRun = args.includes("--dry-run");

    const onlyIndex = args.indexOf("--only");
    const only =
        onlyIndex >= 0 ? args[onlyIndex + 1] : undefined;

    const mongoUri = process.env.MONGODB_URI;

    if (!mongoUri) {
        throw new Error(
            "MONGODB_URI is missing. Configure your .env file first.",
        );
    }

    await mongoose.connect(mongoUri, {
        dbName:
            process.env.MONGODB_DBNAME ??
            "virallens-document-chat",
        serverSelectionTimeoutMS: 10000,
    });

    console.log("Connected to MongoDB.");

    const gridFs = new GridFsService();
    const pdfText = new PdfTextService();
    const chunksService = new ChunksService();

    try {
        const filter = only
            ? {
                fileName: {
                    $regex: only.replace(
                        /[.*+?^${}()|[\]\\]/g,
                        "\\$&",
                    ),
                    $options: "i",
                },
            }
            : {};

        const documents = await DocumentModel.find(filter)
            .sort({ uploadedAt: 1 })
            .exec();

        if (documents.length === 0) {
            console.warn(
                only
                    ? `No document matched "${only}".`
                    : "No documents found. Nothing to reindex.",
            );
            return;
        }

        let indexed = 0;
        let skipped = 0;
        let failed = 0;
        let chunkTotal = 0;

        for (const document of documents) {
            if (!document.gridFsFileId) {
                skipped += 1;

                console.warn(
                    `Skipping "${document.fileName}": no PDF stored in GridFS.`,
                );

                continue;
            }

            try {
                const buffer = await gridFs.download(
                    document.gridFsFileId.toString(),
                );

                const pages = await pdfText.extract(buffer);

                if (pages.length === 0) {
                    throw new Error(
                        "No extractable text. The PDF may be scanned or image-only.",
                    );
                }

                if (dryRun) {
                    indexed += 1;

                    console.log(
                        `[dry-run] "${document.fileName}": ${pages.length} page(s) would be reindexed.`,
                    );

                    continue;
                }

                await chunksService.removeForDocument(
                    document._id.toString(),
                );

                const result =
                    await chunksService.generateForDocument(
                        document._id.toString(),
                        pages,
                    );

                await DocumentModel.updateOne(
                    { _id: document._id },
                    {
                        $set: {
                            status: "completed",
                            pageCount: result.pageCount,
                        },
                    },
                );

                indexed += 1;
                chunkTotal += result.chunkCount;

                console.log(
                    `Reindexed "${document.fileName}": ${result.chunkCount} chunks across ${result.pageCount} pages.`,
                );
            } catch (error) {
                failed += 1;

                console.error(
                    `Failed to reindex "${document.fileName}":`,
                    error,
                );

                if (!dryRun) {
                    await DocumentModel.updateOne(
                        { _id: document._id },
                        { $set: { status: "failed" } },
                    );
                }
            }
        }

        console.log(
            `${dryRun ? "[dry-run] " : ""}Finished: ` +
            `${indexed} processed, ${chunkTotal} chunks written, ` +
            `${skipped} skipped, ${failed} failed.`,
        );

        const ready = await vectorIndexService.ensureIndex();

        console.log(
            ready
                ? "Atlas Vector Search index is ready."
                : "Atlas Vector Search is not ready. Chat will use cosine-scan retrieval.",
        );
    } finally {
        await mongoose.disconnect();
    }
}

main().catch((error: unknown) => {
    console.error("Reindex process failed:", error);
    process.exitCode = 1;
});
