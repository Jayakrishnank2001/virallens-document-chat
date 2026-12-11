import { PDFParse } from "pdf-parse";

import type {
  PageText,
} from "../utils/embedding.util.js";

function normalizeText(
  text: string | undefined
): string {
  return (text ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

export class PdfTextService {
  async extract(buffer: Buffer): Promise<PageText[]> {
    const parser = new PDFParse({
      data: buffer,
    });

    try {
      const result = await parser.getText();

      const pages: PageText[] = (
        result.pages ?? []
      )
        .map((page) => ({
          pageNumber: page.num,
          text: normalizeText(page.text),
        }))
        .filter((page) => page.text.length > 0);

      if (pages.length === 0) {
        const wholeText = normalizeText(result.text);

        if (wholeText) {
          console.warn(
            "No per-page PDF text found. Falling back to whole-document text."
          );

          return [
            {
              pageNumber: 1,
              text: wholeText,
            },
          ];
        }
      }

      console.log(
        `Extracted ${pages.length} page(s) with text.`
      );

      return pages;
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }
}

export const pdfTextService = new PdfTextService();