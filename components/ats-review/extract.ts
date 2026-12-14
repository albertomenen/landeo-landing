/// <reference types="vite/client" />
import { resumeFormat } from "../../lib/cv-upload";
import type { AtsDocument, AtsLocale } from "../../lib/ats-review";

const DATE_ONLY = /^[\s\d/.–—-]*(?:\b(?:19|20)\d{2}\b|present|actualidad|actual|hoy|now)[\s\d/.–—a-záéíóú-]*$/i;

type Item = { str: string; x: number; y: number; width: number };

/** Read a PDF or DOCX into the text, layout and media an ATS parser would see. */
export async function extractForAts(file: File, locale: AtsLocale): Promise<AtsDocument> {
  const { extension } = resumeFormat(file, locale);
  if (extension === "doc") throw new Error(locale === "es" ? "Guarda tu CV como PDF o DOCX para revisarlo." : "Save your résumé as PDF or DOCX to review it.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return extension === "pdf" ? extractPdf(bytes) : extractDocx(bytes);
}

async function extractPdf(bytes: Uint8Array): Promise<AtsDocument> {
  const [pdf, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?raw")]);
  const workerUrl = URL.createObjectURL(new Blob([worker.default], { type: "text/javascript" }));
  const port = new Worker(workerUrl, { type: "module" });
  const workerInstance = pdf.PDFWorker.create({ port });
  let timeout: number | undefined;
  const failed = new Promise<never>((_, reject) => {
    port.addEventListener("error", () => reject(new Error("PDF worker failed")), { once: true });
    timeout = window.setTimeout(() => reject(new Error("PDF analysis timeout")), 25_000);
  });
  try {
    const document = await Promise.race([pdf.getDocument({ data: bytes, stopAtErrors: true, worker: workerInstance }).promise, failed]);
    const imageOps = new Set([pdf.OPS.paintImageXObject, pdf.OPS.paintInlineImageXObject, pdf.OPS.paintImageMaskXObject]);
    let text = "", images = 0, rightChars = 0, bodyChars = 0;
    for (let index = 1; index <= Math.min(document.numPages, 8); index++) {
      const page = await Promise.race([document.getPage(index), failed]);
      const width = page.getViewport({ scale: 1 }).width;
      const content = await Promise.race([page.getTextContent(), failed]);
      // Parser reading order: the content stream order, as pdf.js returns it.
      text += content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("") + "\n";
      const items: Item[] = content.items.flatMap(item => "str" in item && item.str.trim() ? [{ str: item.str.trim(), x: item.transform[4], y: item.transform[5], width: item.width }] : []);
      for (const item of items) {
        if (DATE_ONLY.test(item.str) || item.str.length < 3) continue;
        bodyChars += item.str.length;
        // Text that starts in the right part of the page and doesn't run in from the left margin.
        if (item.x > width * 0.36) rightChars += item.str.length;
      }
      const operators = await Promise.race([page.getOperatorList(), failed]);
      images += operators.fnArray.filter(op => imageOps.has(op)).length;
    }
    return { kind: "pdf", pages: document.numPages, text, columnShare: bodyChars ? rightChars / bodyChars : 0, images, tables: 0 };
  } finally {
    window.clearTimeout(timeout);
    try { workerInstance.destroy(); } finally { port.terminate(); URL.revokeObjectURL(workerUrl); }
  }
}

async function extractDocx(bytes: Uint8Array): Promise<AtsDocument> {
  const { unzipSync } = await import("fflate");
  const files = unzipSync(bytes, { filter: entry => (entry.name === "word/document.xml" || entry.name === "docProps/app.xml") && entry.originalSize <= 4_000_000 });
  const entry = files["word/document.xml"];
  if (!entry) throw new Error("No document.xml");
  const xml = new DOMParser().parseFromString(new TextDecoder().decode(entry), "application/xml");
  const paragraphs = Array.from(xml.getElementsByTagNameNS("*", "p"));
  const text = paragraphs.map(p => Array.from(p.getElementsByTagNameNS("*", "t")).map(t => t.textContent).join("")).join("\n");
  const columns = Array.from(xml.getElementsByTagNameNS("*", "cols")).some(cols => Number(cols.getAttribute("w:num") ?? cols.getAttributeNS("*", "num") ?? 1) > 1);
  const textBoxes = xml.getElementsByTagNameNS("*", "txbxContent").length;
  const appXml = files["docProps/app.xml"] ? new TextDecoder().decode(files["docProps/app.xml"]) : "";
  const pages = Number(/<Pages>(\d+)<\/Pages>/.exec(appXml)?.[1] ?? Math.max(1, Math.round(text.split(/\s+/).length / 450)));
  return {
    kind: "docx",
    pages,
    text,
    columnShare: columns || textBoxes > 1 ? 0.4 : 0,
    images: xml.getElementsByTagNameNS("*", "drawing").length,
    tables: xml.getElementsByTagNameNS("*", "tbl").length,
  };
}
