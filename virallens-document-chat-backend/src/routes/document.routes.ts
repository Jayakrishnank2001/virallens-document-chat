import { Router } from "express";
import multer from "multer";

import {
  listDocuments,
  getDocument,
  uploadDocument,
  replaceDocument,
  previewDocument,
  deleteDocument,
} from "../controllers/document.controller.js";

import { authMiddleware } from "../middleware/auth.middleware.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),

  limits: {
    fileSize: 25 * 1024 * 1024,
  },

  fileFilter: (_req, file, callback) => {
    if (file.mimetype !== "application/pdf") {
      callback(
        new Error("Only PDF files are supported")
      );

      return;
    }

    callback(null, true);
  },
});

router.use(authMiddleware);

router.get("/", listDocuments);

router.get("/:id", getDocument);

router.get("/:id/file", previewDocument);

router.post(
  "/",
  upload.single("file"),
  uploadDocument
);

router.put(
  "/:id/file",
  upload.single("file"),
  replaceDocument
);

router.delete("/:id", deleteDocument);

export default router;