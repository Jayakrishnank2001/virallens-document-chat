import mongoose from "mongoose";
import {
    GridFSBucket,
    ObjectId,
} from "mongodb";
import { Readable } from "node:stream";

export class GridFsService {
    private bucket() {
        const db = mongoose.connection.db;

        if (!db) {
            throw new Error("MongoDB is not connected");
        }

        return new mongoose.mongo.GridFSBucket(db, {
            bucketName: "fs",
        });
    }

    async upload(
        filename: string,
        data: Buffer,
        metadata?: Record<string, unknown>
    ): Promise<ObjectId> {
        const bucket = this.bucket();

        return new Promise<ObjectId>((resolve, reject) => {
            const uploadStream = bucket.openUploadStream(filename, {
                ...(metadata !== undefined && { metadata }),
            });

            uploadStream.once("error", reject);

            uploadStream.once("finish", () => {
                resolve(uploadStream.id as ObjectId);
            });

            uploadStream.end(data);
        });
    }

    async download(
        fileId: ObjectId | string
    ): Promise<Buffer> {
        const bucket = this.bucket();

        const id = new ObjectId(fileId.toString());

        return new Promise<Buffer>((resolve, reject) => {
            const parts: Buffer[] = [];

            const downloadStream =
                bucket.openDownloadStream(id);

            downloadStream.on("data", (chunk: Buffer) => {
                parts.push(chunk);
            });

            downloadStream.once("error", reject);

            downloadStream.once("end", () => {
                resolve(Buffer.concat(parts));
            });
        });
    }

    createDownloadStream(
        fileId: ObjectId | string
    ): Readable {
        const bucket = this.bucket();

        return bucket.openDownloadStream(
            new ObjectId(fileId.toString())
        );
    }

    async remove(
        fileId: ObjectId | string
    ): Promise<void> {
        const bucket = this.bucket();

        await bucket.delete(
            new ObjectId(fileId.toString())
        );
    }
}

export const gridFsService = new GridFsService();