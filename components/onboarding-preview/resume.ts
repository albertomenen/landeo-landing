/// <reference types="vite/client" />
import { resumeFormat } from "../../lib/cv-upload";

export type ResumeSummary = { titles: string[]; skills: string[]; years: string[] };
const vocabulary = ["JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Python", "Java", "Swift", "Kotlin", "SQL", "Excel", "Power BI", "Tableau", "AWS", "Azure", "Docker", "Kubernetes", "Figma", "UX", "SEO", "SEM", "CRM", "Salesforce", "HubSpot", "Customer Success", "Project Management", "Gestión de proyectos", "Atención al cliente", "Contabilidad", "Marketing", "Ventas", "Scrum", "Comunicación", "Finanzas", "Recruiting"];
const role = /\b(?:engineer|developer|designer|analyst|manager|lead|director|consultant|coordinator|specialist|assistant|intern|ingenier[oa]|desarrollador[ao]?|diseñador[ao]?|analista|gerente|consultor[ao]?|coordinador[ao]?|especialista|asistente|técnico|técnica)\b/i;
export function summarizeResume(text: string): ResumeSummary {
  const titles = [...new Set(text.split(/\r?\n/).map(line => line.trim()).filter(line =>
    line.length >= 5 && line.length <= 75 && role.test(line) && !/[@:;]|https?:|^[•*-]|^\d/.test(line) &&
    !/^(?:experienced|responsible|experiencia|trabajo|seeking|my role|como|worked)\b/i.test(line)))].slice(0, 5);
  const skills = vocabulary.filter(skill => new RegExp(`(?:^|[^\\p{L}\\p{N}])${skill.replace(/[.*+?^$${}()|[\]\\]/g, "\\$&")}(?:$|[^\\p{L}\\p{N}])`, "iu").test(text)).slice(0, 12);
  const years = [...new Set(text.match(/\b(?:19[89]\d|20[0-2]\d)\b/g) ?? [])].sort().slice(-8);
  return { titles, skills, years };
}
export async function readResume(file: File, locale: "es" | "en"): Promise<ResumeSummary> {
  const { extension } = resumeFormat(file, locale);
  if (extension === "doc") throw new Error(locale === "es" ? "Para extraer texto del archivo .doc, guárdalo como PDF o DOCX, o continúa sin extraer texto." : "To extract text from a .doc file, save it as PDF or DOCX, or continue without extracting text.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text = "";
  if (extension === "pdf") {
    const [pdf, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?raw")]);
    const workerUrl = URL.createObjectURL(new Blob([worker.default], {type:"text/javascript"}));
    const port = new Worker(workerUrl, {type:"module"});
    const workerInstance = pdf.PDFWorker.create({ port });
    const task = pdf.getDocument({ data:bytes, stopAtErrors:true, worker:workerInstance });
    let timeout: number|undefined;
    const workerReady = new Promise<never>((_, reject)=>{
      port.addEventListener("error",()=>reject(new Error("PDF worker failed")), {once:true});
      timeout=window.setTimeout(()=>reject(new Error("PDF analysis timeout")), 25_000);
    });
    try {
      const document = await Promise.race([task.promise,workerReady]);
      for (let i = 1; i <= Math.min(document.numPages, 12); i++) {
        const page = await Promise.race([document.getPage(i),workerReady]);
        const content = await Promise.race([page.getTextContent(),workerReady]);
        text += content.items.map(item => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "").join("") + "\n";
      }
    } finally {
      window.clearTimeout(timeout);
      try { workerInstance.destroy(); }
      finally { port.terminate(); URL.revokeObjectURL(workerUrl); }
    }
  } else {
    const { unzipSync } = await import("fflate");
    const entry = unzipSync(bytes, { filter: file => file.name === "word/document.xml" && file.originalSize <= 2_000_000 })["word/document.xml"];
    if (entry) {
      const xml = new DOMParser().parseFromString(new TextDecoder().decode(entry), "application/xml");
      text = Array.from(xml.getElementsByTagNameNS("*","p")).map(p =>
        Array.from(p.getElementsByTagNameNS("*","t")).map(t => t.textContent).join("")).join("\n");
    }
  }
  if (!text.trim()) throw new Error(locale === "es" ? "No encontramos texto legible. Prueba otro PDF o continúa sin CV." : "We couldn’t find readable text. Try another PDF or continue without a résumé.");
  return summarizeResume(text);
}
