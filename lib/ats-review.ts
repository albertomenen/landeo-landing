// ATS review: rule-based checks over the text a résumé parser would read.
// Pure logic so it can run in the browser now and on the server later.
import { summarizeResume } from "../components/onboarding-preview/resume";

export type AtsLocale = "es" | "en";
export type AtsSeverity = "high" | "medium" | "low";

/** What we could extract from the file, the way an ATS parser sees it. */
export type AtsDocument = {
  kind: "pdf" | "docx";
  pages: number;
  /** Text in the order a parser reads it. */
  text: string;
  /** Share (0–1) of body text that sits in a second column. */
  columnShare: number;
  images: number;
  tables: number;
};

export type AtsIssue = { id: string; severity: AtsSeverity; penalty: number; title: string; why: string; fix: string };
export type AtsReview = { score: number; issues: AtsIssue[]; strengths: string[]; robotView: string[]; header: { name?: string; contact?: string }; keywords: string[] };

const has = (text: string, pattern: RegExp) => pattern.test(text);

const HEADINGS = {
  experience: /\b(experiencia|experience|work history|employment|trayectoria)\b/i,
  education: /\b(educaci[oó]n|formaci[oó]n|education|estudios|academic)\b/i,
  skills: /\b(habilidades|skills|competencias|aptitudes|conocimientos|herramientas|tools)\b/i,
  summary: /\b(perfil|resumen|sobre m[ií]|summary|profile|about me|objetivo|objective)\b/i,
};

function measurableResults(text: string) {
  const withoutYears = text.replace(/\b(19|20)\d{2}\b/g, " ").replace(/\+?\d[\d\s().-]{7,}\d/g, " ");
  return withoutYears.match(/\d+(?:[.,]\d+)?\s?(?:%|€|\$|k\b|m\b|millones|million|clientes|clients|personas|people|proyectos|projects|usuarios|users)|[€$]\s?\d/gi)?.length ?? 0;
}

export function reviewResume(doc: AtsDocument, locale: AtsLocale): AtsReview {
  const es = locale === "es";
  const t = (spanish: string, english: string) => es ? spanish : english;
  const text = doc.text;
  const words = text.split(/\s+/).filter(Boolean).length;
  const issues: AtsIssue[] = [];
  const strengths: string[] = [];
  const add = (id: string, severity: AtsSeverity, penalty: number, title: string, why: string, fix: string) =>
    issues.push({ id, severity, penalty, title, why, fix });

  if (words < 60) {
    add("scanned", "high", 85,
      t("El filtro no puede leer tu CV", "The filter can't read your résumé"),
      t("Tu CV parece una imagen (escaneado o exportado como foto). Un ATS no ve texto, así que te descarta sin leerlo.", "Your résumé looks like an image (scanned or exported as a picture). An ATS sees no text, so it rejects you unread."),
      t("Expórtalo de nuevo desde Word o Google Docs como PDF con texto seleccionable.", "Export it again from Word or Google Docs as a PDF with selectable text."));
  } else {
    if (doc.columnShare > 0.22) add("columns", "high", 18,
      t("Diseño a dos columnas", "Two-column layout"),
      t("El filtro lee de izquierda a derecha y mezcla las columnas: tus empresas acaban separadas de tus puestos y fechas.", "The filter reads left to right and blends the columns: your companies end up separated from your roles and dates."),
      t("Pásalo a una sola columna, con la experiencia en orden cronológico.", "Switch to a single column, with experience in reverse-chronological order."));
    if (doc.tables > 0) add("tables", "high", 12,
      t("Contenido dentro de tablas", "Content inside tables"),
      t("Muchos ATS se saltan o desordenan el texto de las tablas.", "Many ATS skip or scramble text inside tables."),
      t("Saca el contenido de las tablas y usa párrafos y viñetas.", "Move the content out of tables into paragraphs and bullets."));
    if (!has(text, /[\w.+-]+@[\w-]+\.[\w.]+/)) add("email", "high", 14,
      t("No encontramos tu email", "We can't find your email"),
      t("Sin un email legible, el reclutador no puede contactarte aunque el filtro te apruebe.", "Without a readable email, the recruiter can't contact you even if the filter passes you."),
      t("Escribe tu email como texto en la cabecera, no dentro de un icono o imagen.", "Type your email as text in the header, not inside an icon or image."));
    const missing = (["experience", "education", "skills"] as const).filter(key => !has(text, HEADINGS[key]));
    if (missing.length) {
      const names = missing.map(key => ({ experience: t("Experiencia", "Experience"), education: t("Educación", "Education"), skills: t("Habilidades", "Skills") })[key]);
      add("headings", "medium", 6 * missing.length,
        t("Apartados con nombres poco estándar", "Non-standard section names"),
        t(`El filtro busca apartados con nombres conocidos y no ha encontrado: ${names.join(", ")}.`, `The filter looks for well-known section names and didn't find: ${names.join(", ")}.`),
        t("Usa títulos estándar: Experiencia, Educación, Habilidades.", "Use standard headings: Experience, Education, Skills."));
    }
    if (doc.pages > 2) add("length", "medium", 12,
      t(`${doc.pages} páginas`, `${doc.pages} pages`),
      t("Los reclutadores dedican segundos a cada CV y lo importante queda enterrado.", "Recruiters spend seconds per résumé and the important parts get buried."),
      t("Déjalo en 1 página (2 si tienes más de 10 años de experiencia).", "Keep it to 1 page (2 if you have 10+ years of experience)."));
    if (has(text, /\b(fecha de nacimiento|date of birth|birth ?date|nacionalidad|nationality|g[eé]nero|gender|sexo|estado civil|marital status|dni|nie|pasaporte|passport)\b/i)) add("personal", "medium", 7,
      t("Datos personales que sobran", "Unnecessary personal data"),
      t("Fecha de nacimiento, nacionalidad o género no aportan y algunos filtros los penalizan para evitar sesgos.", "Date of birth, nationality or gender add nothing and some filters penalise them to avoid bias."),
      t("Quítalos. Basta con nombre, ciudad, email, teléfono y LinkedIn.", "Remove them. Name, city, email, phone and LinkedIn are enough."));
    if (doc.images > 0) add("images", "medium", 6,
      t("Foto o imágenes", "Photo or images"),
      t("El filtro ignora las imágenes, y si tu nombre o tus datos están en un icono, no los ve.", "The filter ignores images, and if your name or details sit in an icon, it can't see them."),
      t("Quita la foto y los iconos; deja todo como texto.", "Remove the photo and icons; keep everything as text."));
    if (measurableResults(text) < 2) add("numbers", "low", 8,
      t("Ningún logro con cifras", "No achievements with numbers"),
      t("Describes tareas, no resultados. Las cifras son lo que hace que un reclutador se pare en tu CV.", "You describe tasks, not results. Numbers are what make a recruiter stop on your résumé."),
      t("Añade 2–3 cifras: % de mejora, presupuesto gestionado, número de clientes o proyectos.", "Add 2–3 numbers: % improvement, budget managed, number of clients or projects."));
    if (!has(text, HEADINGS.summary)) add("summary", "low", 5,
      t("Sin resumen profesional", "No professional summary"),
      t("Sin un titular, el filtro y el reclutador tienen que adivinar a qué puesto apuntas.", "Without a headline, the filter and the recruiter have to guess what role you're targeting."),
      t("Añade 2–3 líneas arriba: tu puesto, años de experiencia y tu punto fuerte.", "Add 2–3 lines at the top: your role, years of experience and your strength."));
    if (!has(text, /\+?\d[\d\s().-]{7,}\d/)) add("phone", "low", 4,
      t("No encontramos tu teléfono", "We can't find your phone"),
      t("Muchos reclutadores llaman antes de escribir.", "Many recruiters call before they email."),
      t("Añade tu teléfono con prefijo internacional.", "Add your phone number with the country code."));

    if (doc.columnShare <= 0.22 && !doc.tables) strengths.push(t("Diseño que el filtro lee en orden", "A layout the filter reads in order"));
    if (!issues.some(issue => issue.id === "email" || issue.id === "phone")) strengths.push(t("Email y teléfono legibles", "Readable email and phone"));
    if (has(text, HEADINGS.experience)) strengths.push(t("Experiencia en un apartado claro", "Experience in a clear section"));
    if (doc.pages <= 2) strengths.push(t("Extensión adecuada", "Right length"));
  }

  const order: Record<AtsSeverity, number> = { high: 0, medium: 1, low: 2 };
  issues.sort((a, b) => order[a.severity] - order[b.severity] || b.penalty - a.penalty);
  const score = Math.max(5, Math.min(98, 100 - issues.reduce((sum, issue) => sum + issue.penalty, 0)));
  const lines = text.split(/\n/).map(line => line.replace(/\s+/g, " ").trim()).filter(Boolean);
  const robotView = lines.slice(0, 9);
  const top = lines.slice(0, 30);
  const sectionWord = /^(contact[oa]?|datos|personal|idiomas|languages|perfil|profile|resumen|summary|skills|habilidades|aptitudes|educaci[oó]n|education|formaci[oó]n|experiencia|experience|referencias|references|intereses|interests|sobre m[ií]|about)\b/i;
  const header = {
    name: top.find(line => {
      const words = line.split(" ");
      return words.length >= 2 && words.length <= 5 && line.length <= 45 && !/[@\d:|/·,]/.test(line)
        && !sectionWord.test(line) && words.every(word => /^\p{Lu}/u.test(word) || /^(de|del|la|las|los|y|da|van|von)$/i.test(word));
    }),
    contact: top.find(line => /@|\+?\d[\d\s().-]{7,}\d/.test(line))?.slice(0, 90),
  };
  return { score, issues, strengths, robotView, header, keywords: summarizeResume(text).skills.slice(0, 6) };
}

/** A fictional résumé with typical problems, for the demo. */
export function sampleDocument(locale: AtsLocale): AtsDocument {
  const es = locale === "es";
  const text = es
    ? `EXPERIENCIA LABORAL Lucía Martín Ruiz
Responsable de marketing Datos personales
Gestión de redes sociales y campañas Fecha de nacimiento: 14/03/1994
Grupo Alba · 2021 – Actualidad Nacionalidad: española
Coordinación con agencias y proveedores lucia.martin.mk@gmail.com
Ejecutiva de cuentas Idiomas
Atención a clientes y reporting Inglés, francés
Agencia Norte · 2018 – 2021 Aptitudes
Formación Comunicación, creatividad, trabajo en equipo, Excel, Canva, Meta Ads, Google Ads, HubSpot, SEO, SEM, WordPress, Photoshop, liderazgo, organización, proactividad, empatía, negociación
Grado en Publicidad y RR. PP. · Universidad de Sevilla · 2014 – 2018`
    : `WORK EXPERIENCE Lucía Martín Ruiz
Marketing Manager Personal details
Social media and campaign management Date of birth: 14/03/1994
Grupo Alba · 2021 – Present Nationality: Spanish
Coordinating agencies and vendors lucia.martin.mk@gmail.com
Account Executive Languages
Client service and reporting English, French
Agencia Norte · 2018 – 2021 Skills
Education Communication, creativity, teamwork, Excel, Canva, Meta Ads, Google Ads, HubSpot, SEO, SEM, WordPress, Photoshop, leadership, organisation, proactivity, empathy, negotiation
BA in Advertising and PR · University of Seville · 2014 – 2018`;
  return { kind: "pdf", pages: 3, text, columnShare: 0.41, images: 2, tables: 0 };
}

/**
 * Estimated score once Landeo rewrites the résumé: the rewrite fixes layout, length,
 * personal data, headings and summary, and asks the user for the numbers it lacks.
 * Never lower than the current score.
 */
export function projectedScore(review: AtsReview) {
  return review.issues.length ? Math.max(review.score, 96) : review.score;
}

/** A résumé that already passes filters: the pitch becomes tailoring it to each job. */
export function needsTailoringOnly(review: AtsReview) {
  return review.score >= 85 && !review.issues.some(issue => issue.severity === "high");
}
