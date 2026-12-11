import type {
    Request,
    Response,
    NextFunction,
} from "express";

import type {
    AuthenticatedRequest,
} from "../types/auth.types.js";

import { AppError } from "../services/auth.service.js";
import { documentsService } from "../services/document.service.js";

type DocumentRequest = AuthenticatedRequest & {
    file?: Express.Multer.File;
};

function getUserId(req: AuthenticatedRequest): string {
    if (!req.user?.id) {
        throw new AppError(401, "Authentication required");
    }

    return req.user.id;
}

export const listDocuments = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const documents = await documentsService.list(
            getUserId(req)
        );

        res.status(200).json({
            success: true,
            documents,
        });
    } catch (error) {
        next(error);
    }
};

export const getDocument = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const id = req.params.id;

        if (typeof id !== "string" || id.length === 0) {
            throw new AppError(400, "Document ID is required");
        }

        const document = await documentsService.get(
            id,
            getUserId(req)
        );

        res.status(200).json({
            success: true,
            document,
        });
    } catch (error) {
        next(error);
    }
};

export const uploadDocument = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        if (!req.file) {
            throw new AppError(
                400,
                'No file uploaded. Please provide a "file" field.'
            );
        }

        const document = await documentsService.create(
            req.file,
            getUserId(req)
        );

        res.status(201).json({
            success: true,
            message: "Document uploaded successfully. Processing started.",
            document,
        });
    } catch (error) {
        next(error);
    }
};

export const replaceDocument = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const id = req.params.id;

        if (typeof id !== "string" || id.length === 0) {
            throw new AppError(400, "Document ID is required");
        }

        if (!req.file) {
            throw new AppError(
                400,
                'No replacement file uploaded. Please provide a "file" field.'
            );
        }

        const document = await documentsService.replace(
            id,
            req.file,
            getUserId(req)
        );

        res.status(200).json({
            success: true,
            message: "Document replaced successfully. Reprocessing started.",
            document,
        });
    } catch (error) {
        next(error);
    }
};

export const previewDocument = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const id = req.params.id;

        if (typeof id !== "string" || id.length === 0) {
            throw new AppError(400, "Document ID is required");
        }


        const file = await documentsService.openFile(
            id,
            getUserId(req)
        );

        const encodedName = encodeURIComponent(file.fileName);

        const download = req.query.download === "true";

        const disposition = download
            ? "attachment"
            : "inline";

        res.setHeader("Content-Type", file.mimeType);

        res.setHeader(
            "Content-Disposition",
            `${disposition}; filename="${encodedName}"; filename*=UTF-8''${encodedName}`
        );

        res.setHeader("Content-Length", file.size);

        res.setHeader("X-Content-Type-Options", "nosniff");

        file.stream.once("error", (error) => {
            if (res.headersSent) {
                res.destroy(error);
            } else {
                next(error);
            }
        });

        file.stream.pipe(res);
    } catch (error) {
        next(error);
    }
};

export const deleteDocument = async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        const id = req.params.id;

        if (typeof id !== "string" || id.length === 0) {
            throw new AppError(400, "Document ID is required");
        }

        const result = await documentsService.remove(
            id,
            getUserId(req)
        );

        res.status(200).json({
            success: true,
            message: "Document deleted successfully",
            ...result,
        });
    } catch (error) {
        next(error);
    }
};