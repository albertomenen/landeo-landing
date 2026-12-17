"use client";

import { readStoredPromo } from "./PromoCapture";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AnimatePresence,
  LazyMotion,
  MotionConfig,
  domAnimation,
  animate,
  m,
} from "motion/react";
import Link from "./SafeLink";
import { Brand } from "./Brand";
import { OnboardingIcon } from "./OnboardingIcon";
import { FirstMonthRoadmap, UnlockedBriefcase } from "./OnboardingVisuals";
import { AtsFindings, AtsScanning, atsStyles } from "./ats-review/AtsReviewParts";
import { needsTailoringOnly, reviewResume, type AtsReview } from "../lib/ats-review";
import { completeWebOnboarding } from "../lib/landeo";
import { CvUploadError, resumeFormat } from "../lib/cv-upload";
import { createSupabaseBrowserClient, getResilientSession } from "../lib/supabase/client";
import { trackProductEvent } from "../lib/analytics";
import { onboardingOperation, OnboardingOperationError, safeErrorCode, type OnboardingStage } from "../lib/onboarding-operation";
import { rememberLocale } from "../lib/locale";

type Locale = "es" | "en";
type Step =
  | "search"
  | "priorities"
  | "apps"
  | "proof"
  | "role"
  | "experience"
  | "city"
  | "authorization"
  | "salary"
  | "goal"
  | "goalProof"
  | "interviews"
  | "deadline"
  | "feasibility"
  | "blocker"
  | "outcome"
  | "potential"
  | "source"
  | "promo"
  | "resume"
  | "ats"
  | "welcome";
type Choice = {
  id: string;
  icon: string;
  es: string;
  en: string;
  subEs?: string;
  subEn?: string;
};
type Answers = {
  search: string;
  priorities: string[];
  apps: string;
  category: string;
  specialties: string[];
  experience: string;
  city: string;
  workAuthorization: string;
  currency: string;
  salaryMin: number;
  salaryMax: number;
  goal: string;
  interviews: number;
  deadline: string;
  blocker: string;
  outcome: string;
  source: string;
  promoCode: string;
};

const steps: Step[] = [
  "search",
  "priorities",
  "apps",
  "proof",
  "role",
  "experience",
  "city",
  "authorization",
  "salary",
  "goal",
  "goalProof",
  "interviews",
  "deadline",
  "feasibility",
  "blocker",
  "outcome",
  "potential",
  "source",
  "promo",
  "resume",
  "ats",
  "welcome",
];
// Single-choice steps: tapping an option moves on, so Continue only shows once an answer exists (e.g. after going back).
const autoAdvanceSteps = new Set<Step>(["search", "apps", "experience", "authorization", "goal", "deadline", "blocker", "outcome", "source"]);
const initial: Answers = {
  search: "",
  priorities: [],
  apps: "",
  category: "",
  specialties: [],
  experience: "",
  city: "",
  workAuthorization: "",
  currency: "EUR",
  salaryMin: 40000,
  salaryMax: 80000,
  goal: "",
  interviews: 3,
  deadline: "",
  blocker: "",
  outcome: "",
  source: "",
  promoCode: "",
};
const make = (rows: string[][]): Choice[] =>
  rows.map(([id, icon, es, en, subEs, subEn]) => ({
    id,
    icon,
    es,
    en,
    subEs,
    subEn,
  }));

const choices = {
  search: make([
    [
      "yes",
      "target",
      "Sí, estoy buscando activamente",
      "Yes, I’m actively looking",
      "Quiero encontrar algo mejor cuanto antes.",
      "I want to find something better soon.",
    ],
    [
      "open",
      "radar",
      "Estoy abierto a oportunidades",
      "I’m open to opportunities",
      "Cambiaría por la oportunidad adecuada.",
      "I’d move for the right opportunity.",
    ],
    [
      "no",
      "compass",
      "No, solo estoy explorando",
      "No, I’m just exploring",
      "Quiero conocer mis opciones.",
      "I want to understand my options.",
    ],
  ]),
  priorities: make([
    ["benefits", "gift", "Grandes beneficios", "Great benefits"],
    ["flexibility", "clock", "Horario flexible", "Flexible hours"],
    [
      "startup",
      "rocket",
      "Startup con inversores top",
      "Cool startup backed by top investors",
    ],
    ["salary", "coins", "Mejor salario", "Better pay"],
    ["remote", "home", "Trabajo remoto", "Remote work"],
    ["growth", "trending", "Crecimiento profesional", "Career growth"],
    ["culture", "heart", "Gran cultura", "Great culture"],
    ["stability", "shield", "Estabilidad", "Stability"],
  ]),
  apps: make([
    [
      "yes",
      "check",
      "Sí",
      "Yes",
      "He probado LinkedIn, InfoJobs u otras.",
      "I’ve tried LinkedIn, Indeed or others.",
    ],
    [
      "no",
      "sparkle",
      "No",
      "No",
      "Landeo será mi primera app de empleo.",
      "Landeo will be my first job app.",
    ],
  ]),
  categories: make([
    ["software", "code", "Ingeniería de software", "Software engineering"],
    ["healthcare", "pulse", "Salud", "Healthcare"],
    ["consulting", "briefcase", "Consultoría", "Consulting"],
    ["hr", "users", "Recursos humanos", "Human resources"],
    ["data", "chip", "Datos e IA", "Data & AI"],
    ["product", "layers", "Producto", "Product"],
    ["design", "pen", "Diseño", "Design"],
    ["marketing", "megaphone", "Marketing y ventas", "Marketing & sales"],
    ["finance", "chart", "Finanzas", "Finance"],
    ["operations", "cog", "Operaciones", "Operations"],
  ]),
  experience: make([
    ["internship", "seed", "Prácticas", "Internship"],
    ["entry", "graduation", "Entry level y recién graduado", "Entry level & graduate"],
    ["junior", "level1", "Junior (1–2 años)", "Junior (1–2 years)"],
    ["mid", "level2", "Mid level (3–5 años)", "Mid level (3–5 years)"],
    ["senior", "star", "Senior (6–9 años)", "Senior (6–9 years)"],
    [
      "expert",
      "crown",
      "Expert y liderazgo (10+ años)",
      "Expert & leadership (10+ years)",
    ],
  ]),
  goals: make([
    ["asap", "zap", "Conseguir empleo cuanto antes", "Land a job ASAP"],
    ["money", "coins", "Ganar más dinero", "Make more money"],
    ["dream", "star", "Conseguir el trabajo de mis sueños", "Land my dream job"],
    ["looking", "eye", "Solo estoy mirando", "Just looking"],
  ]),
  deadlines: make([
    ["1-month", "1", "En 1 mes", "In 1 month"],
    ["3-months", "3", "En 3 meses", "In 3 months"],
    ["6-months", "6", "En 6 meses", "In 6 months"],
    ["12-months", "12", "En 12 meses", "In 12 months"],
  ]),
  blockers: make([
    [
      "volume",
      "send",
      "No envío suficientes candidaturas",
      "I’m not applying enough",
    ],
    ["interviews", "message", "No consigo entrevistas", "I can’t land interviews"],
    ["not-ready", "hourglass", "Todavía no estoy preparado", "I’m not ready yet"],
    ["offers", "search", "Faltan buenas ofertas", "I can’t find great job offers"],
  ]),
  outcomes: make([
    ["money", "coins", "Ganar mucho más dinero", "Make a lot more money"],
    ["family", "users", "Apoyar a mi familia", "Support my family"],
    [
      "exciting",
      "sparkle",
      "Encontrar un trabajo que me ilusione",
      "Find a job that excites me",
    ],
    ["time", "hourglass", "Recuperar mi tiempo", "Get my time back"],
  ]),
  sources: make([
    ["social", "hash", "Redes sociales", "Social media"],
    ["influencer", "play", "Creador de contenido", "Influencer / creator"],
    ["friend", "users", "Amigo o compañero", "Friend or colleague"],
    ["advertisement", "megaphone", "Anuncio", "Advertisement"],
    ["search", "search", "Buscador", "Search engine"],
    ["other", "dots", "Otro", "Other"],
  ]),
};

const specialtyRows: Record<string, string[][]> = {
  software: [
    ["frontend", "Frontend", "Frontend"],
    ["backend", "Backend", "Backend"],
    ["full-stack", "Full-stack", "Full-stack"],
    ["mobile", "Mobile", "Mobile"],
    ["devops", "DevOps / Cloud", "DevOps / Cloud"],
    ["qa", "QA Automation", "QA Automation"],
    ["management", "Engineering Management", "Engineering Management"],
  ],
  healthcare: [
    ["medicine", "Medicina", "Medicine"],
    ["nursing", "Enfermería", "Nursing"],
    ["biotech", "Biotecnología", "Biotech"],
    ["pharmacy", "Farmacia", "Pharmacy"],
    ["healthtech", "HealthTech", "HealthTech"],
    ["clinical", "Investigación clínica", "Clinical research"],
  ],
  consulting: [
    ["strategy", "Estrategia", "Strategy"],
    ["technology", "Tecnología", "Technology"],
    ["operations", "Operaciones", "Operations"],
    ["digital", "Transformación digital", "Digital transformation"],
    ["people", "People & Organization", "People & Organization"],
  ],
  hr: [
    ["recruiting", "Selección de talento", "Talent acquisition"],
    ["people-ops", "People Operations", "People Operations"],
    ["learning", "Formación y desarrollo", "Learning & development"],
    ["compensation", "Compensación y beneficios", "Compensation & benefits"],
    ["hrbp", "HR Business Partner", "HR Business Partner"],
  ],
  data: [
    ["analyst", "Data Analyst", "Data Analyst"],
    ["scientist", "Data Scientist", "Data Scientist"],
    ["engineer", "Data Engineer", "Data Engineer"],
    ["ml", "Machine Learning", "Machine Learning"],
    ["bi", "Business Intelligence", "Business Intelligence"],
    ["ai", "AI Engineer", "AI Engineer"],
  ],
  product: [
    ["pm", "Product Manager", "Product Manager"],
    ["owner", "Product Owner", "Product Owner"],
    ["growth", "Growth Product", "Growth Product"],
    ["technical", "Technical Product Manager", "Technical Product Manager"],
    ["product-ops", "Product Operations", "Product Operations"],
  ],
  design: [
    ["product-design", "Product Design", "Product Design"],
    ["ux-ui", "UX/UI", "UX/UI"],
    ["research", "UX Research", "UX Research"],
    ["graphic", "Diseño gráfico", "Graphic Design"],
    ["motion", "Motion Design", "Motion Design"],
    ["systems", "Design Systems", "Design Systems"],
  ],
  marketing: [
    ["growth", "Growth", "Growth"],
    ["performance", "Performance Marketing", "Performance Marketing"],
    ["content", "Contenido", "Content"],
    ["brand", "Marca", "Brand"],
    ["sales", "Ventas", "Sales"],
    ["success", "Customer Success", "Customer Success"],
  ],
  finance: [
    ["accounting", "Contabilidad", "Accounting"],
    ["fpa", "FP&A", "FP&A"],
    ["banking", "Banca de inversión", "Investment banking"],
    ["audit", "Auditoría", "Audit"],
    ["fintech", "Fintech", "Fintech"],
    ["risk", "Riesgo y cumplimiento", "Risk & compliance"],
  ],
  operations: [
    ["project", "Project Management", "Project management"],
    ["supply", "Cadena de suministro", "Supply chain"],
    ["legal", "Legal", "Legal"],
    ["customer", "Operaciones de clientes", "Customer operations"],
    ["procurement", "Compras", "Procurement"],
  ],
};
const specialties: Record<string, Choice[]> = Object.fromEntries(
  Object.entries(specialtyRows).map(([key, rows]) => [
    key,
    rows.map(([id, es, en], i) => ({ id, icon: String(i + 1), es, en })),
  ]),
);
type WorldCity = {
  n: string;
  a: string;
  c: string;
  cc: string;
  r: string;
  p: number;
};
let worldCitiesPromise: Promise<WorldCity[]> | null = null;
// The bundled city list uses English names. Spanish speakers type these, so
// they must match too; keyed by `${name}|${country code}`.
const CITY_ALIASES: Record<string, string[]> = {
  "Mexico City|MX": ["Ciudad de México", "CDMX", "México DF"],
  "Munich|DE": ["München", "Múnich"],
  "Lisbon|PT": ["Lisboa"],
  "Florence|IT": ["Firenze", "Florencia"],
  "Rome|IT": ["Roma"],
  "Vienna|AT": ["Wien", "Viena"],
  "Prague|CZ": ["Praha", "Praga"],
  "Warsaw|PL": ["Warszawa", "Varsovia"],
  "Moscow|RU": ["Moscú"],
  "Brussels|BE": ["Bruxelles", "Bruselas"],
  "Copenhagen|DK": ["København", "Copenhague"],
  "Athens|GR": ["Atenas"],
};
const loadWorldCities = () =>
  (worldCitiesPromise ??= fetch("/cities-world.json").then((response) => {
    if (!response.ok) throw new Error("city_database");
    return response.json() as Promise<WorldCity[]>;
  }));

const copy = {
  es: {
    step: "Paso",
    of: "de",
    exit: "Salir",
    back: "Atrás",
    continue: "Continuar",
    skip: "Saltar",
    finish: "Encontrar empleos",
    saving: "Guardando tu perfil…",
    selectUpTo: "Selecciona hasta tres opciones.",
    selectSpecialty: "Ahora elige una o varias especialidades.",
    cityPlaceholder: "Busca o escribe una ciudad",
    currency: "Moneda",
    minimum: "Mínimo",
    maximum: "Máximo",
    realistic: "Es un objetivo realista con un proceso constante.",
    difficult:
      "Es un objetivo exigente. Hará falta volumen, buen encaje y constancia.",
    promoPlaceholder: "Escribe tu código",
    promoHelp: "Lo verificaremos cuando actives Landeo Pro mediante Stripe.",
    upload: "Pulsa aquí para elegir tu CV",
    replace: "Cambiar archivo",
    resumeHelp: "o arrástralo aquí · PDF, DOC o DOCX · máximo 10 MB",
    error:
      "No pudimos guardar tu perfil. Comprueba tu sesión e inténtalo otra vez.",
    language: "Cambiar idioma",
    resultsVary:
      "Estimación ilustrativa basada en aumentar las candidaturas relevantes. Los resultados dependen del perfil y el mercado.",
    titles: {
      search: "¿Estás buscando un nuevo empleo?",
      priorities: "¿Qué es lo más importante en un nuevo empleo?",
      apps: "¿Has probado otras apps de búsqueda de empleo?",
      role: "¿Qué tipo de empleo estás buscando?",
      experience: "¿Cuánta experiencia tienes?",
      city: "¿En qué ciudad estás buscando?",
      authorization: "¿Cuál es tu autorización para trabajar?",
      salary: "¿Qué rango salarial esperas?",
      goal: "¿Cuál es tu objetivo?",
      interviews: "¿Cuántas entrevistas quieres por semana?",
      deadline: "¿Cuándo necesitas un nuevo empleo?",
      blocker: "¿Qué te impide alcanzar tus objetivos?",
      outcome: "¿Qué quieres conseguir?",
      source: "¿Cómo conociste Landeo?",
      promo: "¿Tienes un código promocional?",
      resume: "Sube tu CV",
      ats: "Así ven tu CV los filtros",
    },
    subtitles: {
      search: "Adaptaremos las oportunidades y el ritmo a tu situación.",
      priorities: "Landeo usará estas señales para ordenar mejor tu feed.",
      apps: "No hay una respuesta correcta; queremos conocer tu punto de partida.",
      role: "Primero elige un área y después afina la especialidad.",
      experience: "Evitaremos mostrarte puestos demasiado junior o senior.",
      city: "Usaremos tu ubicación para encontrar opciones cercanas, híbridas o remotas.",
      authorization:
        "Solo te mostraremos oportunidades compatibles con tu situación laboral.",
      salary: "Ajusta el rango bruto anual que quieres encontrar.",
      goal: "Tu objetivo marcará cómo priorizamos las oportunidades.",
      interviews: "Define un objetivo semanal. Te diremos si parece realista.",
      deadline: "Esto nos ayuda a recomendar un ritmo de búsqueda.",
      blocker: "Nos centraremos primero en eliminar el obstáculo principal.",
      outcome: "Elige el cambio que tendría más impacto en tu vida.",
      source: "Tu respuesta nos ayuda a encontrar a más personas como tú.",
      promo:
        "Si tienes un código de Stripe, puedes añadirlo ahora o saltar este paso.",
      resume:
        "Tu CV se guarda de forma privada y se usa para preparar candidaturas que tú autorices.",
      ats: "Lo hemos revisado como lo hace un ATS, el programa que lee los CV antes que una persona.",
    },
  },
  en: {
    step: "Step",
    of: "of",
    exit: "Exit",
    back: "Back",
    continue: "Continue",
    skip: "Skip",
    finish: "Find jobs",
    saving: "Saving your profile…",
    selectUpTo: "Choose up to three options.",
    selectSpecialty: "Now choose one or more specializations.",
    cityPlaceholder: "Search or type a city",
    currency: "Currency",
    minimum: "Minimum",
    maximum: "Maximum",
    realistic: "This is a realistic target with a consistent process.",
    difficult:
      "This is an ambitious target. It will take volume, strong fit and consistency.",
    promoPlaceholder: "Enter your code",
    promoHelp: "We’ll verify it when you activate Landeo Pro through Stripe.",
    upload: "Tap here to choose your résumé",
    replace: "Replace file",
    resumeHelp: "or drag it here · PDF, DOC or DOCX · 10 MB maximum",
    error: "We couldn’t save your profile. Check your session and try again.",
    language: "Change language",
    resultsVary:
      "Illustrative estimate based on increasing relevant applications. Results vary by profile and market.",
    titles: {
      search: "Are you looking for a new job?",
      priorities: "What’s most important in a new job?",
      apps: "Have you tried other job search apps?",
      role: "What kind of job are you looking for?",
      experience: "How much experience do you have?",
      city: "Where are you looking for work?",
      authorization: "What is your work authorization status?",
      salary: "Expected salary range?",
      goal: "What’s your goal?",
      interviews: "How many interviews do you want per week?",
      deadline: "When do you need a new job?",
      blocker: "What’s stopping you from reaching your goals?",
      outcome: "What do you want to accomplish?",
      source: "How did you hear about Landeo?",
      promo: "Do you have a promo code?",
      resume: "Upload your résumé",
      ats: "How filters see your résumé",
    },
    subtitles: {
      search: "We’ll tailor your opportunities and pace to your situation.",
      priorities: "Landeo will use these signals to rank your feed.",
      apps: "There’s no right answer; we just want to understand your starting point.",
      role: "Choose a field first, then narrow it down to a specialization.",
      experience: "We’ll avoid roles that are far too junior or senior.",
      city: "We’ll use your location to find nearby, hybrid and remote roles.",
      authorization:
        "We’ll only show opportunities compatible with your work status.",
      salary: "Set the annual gross salary range you want to see.",
      goal: "Your goal will shape how we prioritize opportunities.",
      interviews:
        "Set a weekly target and we’ll tell you how realistic it looks.",
      deadline: "This helps us recommend the right job-search pace.",
      blocker: "We’ll focus first on removing your biggest obstacle.",
      outcome:
        "Choose the change that would have the biggest impact on your life.",
      source: "Your answer helps us reach more people like you.",
      promo: "If you have a Stripe code, add it now or skip this step.",
      resume:
        "Your résumé stays private and is used to prepare applications you authorize.",
      ats: "We checked it the way an ATS does: the software that reads résumés before a person does.",
    },
  },
} as const;

const label = (item: Choice, locale: Locale) =>
  locale === "es" ? item.es : item.en;
const subtitle = (item: Choice, locale: Locale) =>
  locale === "es" ? item.subEs : item.subEn;
const money = (value: number, currency: string, locale: Locale) =>
  new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
const normalizeSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
const selectedCountry = (city: string) => {
  const parts = city.split(",").map((part) => part.trim()).filter(Boolean);
  return parts.at(-1) || "";
};
const euCountries = new Set([
  "Austria",
  "Belgium",
  "Bulgaria",
  "Croatia",
  "Cyprus",
  "Czechia",
  "Denmark",
  "Estonia",
  "Finland",
  "France",
  "Germany",
  "Greece",
  "Hungary",
  "Ireland",
  "Italy",
  "Latvia",
  "Lithuania",
  "Luxembourg",
  "Malta",
  "Netherlands",
  "Poland",
  "Portugal",
  "Romania",
  "Slovakia",
  "Slovenia",
  "Spain",
  "Sweden",
]);
const authorizationChoices = (city: string, locale: Locale): Choice[] => {
  const country = selectedCountry(city) || (locale === "es" ? "el país seleccionado" : "the selected country");
  const eu = euCountries.has(country);
  if (locale === "es") {
    return make([
      [
        "citizen",
        "shield",
        eu ? "Tengo derecho a trabajar en la UE/EEE" : `Soy ciudadano o residente de ${country}`,
        "",
        eu ? "Ciudadanía o residencia que permite trabajar sin patrocinio." : "Puedo trabajar sin patrocinio de la empresa.",
        "",
      ],
      ["permit", "passport", `Tengo un permiso de trabajo válido para ${country}`, "", "El permiso está vigente para este mercado.", ""],
      ["sponsorship", "globe", "Necesito patrocinio de visado", "", "Priorizaremos empresas que puedan patrocinarlo.", ""],
      ["unsure", "help", "No estoy seguro", "", "Podrás completarlo o corregirlo más adelante.", ""],
    ]);
  }
  return make([
    [
      "citizen",
      "shield",
      "",
      eu ? "I have the right to work in the EU/EEA" : `I’m a citizen or resident of ${country}`,
      "",
      eu ? "Citizenship or residency lets me work without sponsorship." : "I can work without employer sponsorship.",
    ],
    ["permit", "passport", "", `I have a valid work permit for ${country}`, "", "My permit is valid for this market."],
    ["sponsorship", "globe", "", "I need visa sponsorship", "", "We’ll prioritize employers that can sponsor."],
    ["unsure", "help", "", "I’m not sure", "", "You can complete or update this later."],
  ]);
};
const routeCompanies: Record<string, Array<[string, string, number]>> = {
  software: [
    ["OpenAI", "/company-logos/openai.png", 94],
    ["Anthropic", "/company-logos/anthropic.webp", 91],
    ["Google", "/company-logos/google.webp", 89],
    ["SpaceX", "/company-logos/spacex.png", 86],
  ],
  marketing: [
    ["Spotify", "/company-logos/spotify.png", 93],
    ["HubSpot", "/company-logos/hubspot.png", 90],
    ["Notion", "/company-logos/notion.webp", 88],
    ["Google", "/company-logos/google.webp", 85],
  ],
  operations: [
    ["Tesla", "/company-logos/tesla.png", 92],
    ["SpaceX", "/company-logos/spacex.png", 89],
    ["Apple", "/company-logos/apple.svg", 87],
    ["Google", "/company-logos/google.webp", 84],
  ],
  default: [
    ["Notion", "/company-logos/notion.webp", 92],
    ["Apple", "/company-logos/apple.svg", 90],
    ["Spotify", "/company-logos/spotify.png", 87],
    ["OpenAI", "/company-logos/openai.png", 85],
  ],
};
const stepMotion = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? 42 : -42,
    scale: 0.985,
  }),
  center: { opacity: 1, x: 0, scale: 1 },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction > 0 ? -34 : 34,
    scale: 0.99,
  }),
};
const choiceListMotion = {
  hidden: {},
  show: { transition: { staggerChildren: 0.045, delayChildren: 0.05 } },
};
const choiceMotion = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.24 } },
  // Label so the drawn icon inside can react to the same hover.
  hover: { y: -2 },
};

export default function Onboarding() {
  const [index, setIndex] = useState(0),
    [direction, setDirection] = useState(1),
    [locale, setLocale] = useState<Locale>("es"),
    [answers, setAnswers] = useState<Answers>(initial),
    [resume, setResume] = useState<File | null>(null),
    [ats, setAts] = useState<{ file: File; review: AtsReview | null; failed: boolean } | null>(null),
    [atsStage, setAtsStage] = useState(0),
    [saving, setSaving] = useState(false),
    [uploadAttempt, setUploadAttempt] = useState(0),
    [uploadFailed, setUploadFailed] = useState(false),
    [saveStage, setSaveStage] = useState<OnboardingStage>("session"),
    [saveAttempt, setSaveAttempt] = useState(1),
    [error, setError] = useState(""),
    [reportOpen, setReportOpen] = useState(false),
    [reportDescription, setReportDescription] = useState(""),
    [cityOpen, setCityOpen] = useState(false),
    [cityResults, setCityResults] = useState<WorldCity[]>([]),
    [cityLoading, setCityLoading] = useState(false),
    [draftReady, setDraftReady] = useState(false),
    [completionChecked, setCompletionChecked] = useState(false),
    [completionError, setCompletionError] = useState(false),
    [sessionMissing, setSessionMissing] = useState(false);
  const finishing = useRef(false);
  const fileRef = useRef<HTMLInputElement>(null),
    step = steps[index],
    t = copy[locale],
    ambitious = answers.interviews > 4,
    categorySpecialties = specialties[answers.category] ?? [];
  useEffect(() => {
    let active = true;
    async function guardCompletedOnboarding() {
      // Local-only visual preview (localhost + ?preview=1): skips the session check. Saving still needs a real session.
      if (process.env.NODE_ENV !== "production" && window.location.hostname === "localhost" && new URLSearchParams(window.location.search).has("preview")) {
        if (active) setCompletionChecked(true);
        return;
      }
      let redirecting = false;
      try {
        const client = createSupabaseBrowserClient();
        const session = await onboardingOperation("session", () => getResilientSession(), {locale, attempts:1, timeoutMs:20_000});
        const user = session?.user;
        if (!user) {
          if (active) {
            setSessionMissing(true);
            setCompletionChecked(true);
          }
          return;
        }
        if (user) {
          const profile = await onboardingOperation("profile_read", async signal => {
            const {data,error} = await client.from("profiles").select("onboarding_completed_at").eq("id",user.id).abortSignal(signal).maybeSingle();
            if(error)throw error;return data;
          }, {locale});
          if (!active) return;
          if (profile?.onboarding_completed_at) {
            redirecting = true;
            try { localStorage.removeItem("landeo-onboarding-draft"); } catch { /* Optional local draft. */ }
            window.location.replace("/app/jobs");
            return;
          }
        }
        if (active && !redirecting) setCompletionChecked(true);
      } catch (reason) {
        trackProductEvent("onboarding_initialization_failed", {error_code:safeErrorCode(reason),stage:reason instanceof OnboardingOperationError?reason.stage:"unknown"});
        if (active) setCompletionError(true);
      }
    }
    void guardCompletedOnboarding();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!completionChecked || sessionMissing || !draftReady) return;
    trackProductEvent("onboarding_step_viewed", {
      step,
      step_number: index + 1,
      total_steps: steps.length,
    });
    trackProductEvent(`onboarding_step_${index + 1}_viewed`, {step_number:index+1});
  }, [completionChecked, index, sessionMissing, step, draftReady]);
  useEffect(() => {
    let saved: string | null = null, draft: string | null = null;
    try { saved=localStorage.getItem("landeo-locale"); draft=localStorage.getItem("landeo-onboarding-draft"); } catch { /* Storage restrictions must not block onboarding. */ }
    queueMicrotask(() => {
      if (saved === "es" || saved === "en") setLocale(saved);
      else if (!navigator.language.toLowerCase().startsWith("es")) {
        setLocale("en");
        setAnswers((a) => ({
          ...a,
          currency: "USD",
          salaryMin: 50000,
          salaryMax: 100000,
        }));
      }
      if (draft) {
        try {
          const parsed = JSON.parse(draft) as {
            answers?: Partial<Answers>;
            index?: number;
          };
          if (parsed.answers) setAnswers((a) => ({ ...a, ...parsed.answers }));
          if (typeof parsed.index === "number")
            setIndex(
              Math.min(Math.max(0, parsed.index), steps.indexOf("resume")),
            );
        } catch {
          try { localStorage.removeItem("landeo-onboarding-draft"); } catch { /* Optional storage. */ }
        }
      }
      // Code from a campaign link (components/PromoCapture.tsx) fills the
      // promo step unless the person already typed one.
      const linkPromo = readStoredPromo();
      if (linkPromo) setAnswers((a) => (a.promoCode ? a : { ...a, promoCode: linkPromo }));
      setDraftReady(true);
    });
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    rememberLocale(locale);
  }, [locale]);
  useEffect(() => {
    if (draftReady) try {
      localStorage.setItem(
        "landeo-onboarding-draft",
        JSON.stringify({ answers, index }),
      );
    } catch { /* Keep answers in memory even when browser storage is unavailable. */ }
  }, [answers, index, draftReady]);
  useEffect(() => {
    const query = normalizeSearch(answers.city);
    if (!cityOpen || query.length < 2) return;
    const timer = window.setTimeout(async () => {
      setCityLoading(true);
      try {
        const database = await loadWorldCities(),
          prefix: WorldCity[] = [],
          partial: WorldCity[] = [],
          seen = new Set<string>();
        for (const city of database) {
          const key = `${city.n}|${city.cc}`,
            names = [city.n, city.a, ...(CITY_ALIASES[key] ?? [])]
              .filter(Boolean)
              .map(normalizeSearch),
            country = normalizeSearch(city.c);
          if (seen.has(key)) continue;
          if (names.some((name) => name.startsWith(query))) {
            prefix.push(city);
            seen.add(key);
          } else if (
            names.some((name) => name.includes(query)) ||
            country.startsWith(query)
          ) {
            partial.push(city);
            seen.add(key);
          }
        }
        setCityResults([...prefix, ...partial].slice(0, 8));
      } catch {
        setCityResults([]);
      } finally {
        setCityLoading(false);
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [answers.city, cityOpen]);
  const setOne = (key: keyof Answers, value: string | number) =>
    setAnswers((a) => ({ ...a, [key]: value }));
  // Single-choice steps advance by themselves; the short pause lets the selection register visually.
  const [advanceRequest, setAdvanceRequest] = useState(0);
  const chooseOne = (key: keyof Answers, value: string) => {
    setOne(key, value);
    setAdvanceRequest((count) => count + 1);
  };
  const togglePriority = (id: string) =>
    setAnswers((a) => ({
      ...a,
      priorities: a.priorities.includes(id)
        ? a.priorities.filter((x) => x !== id)
        : [...a.priorities, id].slice(-3),
    }));
  const toggleSpecialty = (id: string) =>
    setAnswers((a) => ({
      ...a,
      specialties: a.specialties.includes(id)
        ? a.specialties.filter((x) => x !== id)
        : [...a.specialties, id],
    }));
  const chooseCategory = (id: string) => {
    setAnswers((a) => ({
      ...a,
      category: id,
      specialties: a.category === id ? a.specialties : [],
    }));
    window.setTimeout(
      () =>
        document
          .getElementById("role-specialties")
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      90,
    );
  };
  const canContinue = useMemo(() => {
    switch (step) {
      case "search":
        return !!answers.search;
      case "priorities":
        return !!answers.priorities.length;
      case "apps":
        return !!answers.apps;
      case "role":
        return !!answers.category && !!answers.specialties.length;
      case "experience":
        return !!answers.experience;
      case "city":
        return answers.city.trim().length > 1;
      case "authorization":
        return !!answers.workAuthorization;
      case "salary":
        return answers.salaryMax > answers.salaryMin;
      case "goal":
        return !!answers.goal;
      case "deadline":
        return !!answers.deadline;
      case "blocker":
        return !!answers.blocker;
      case "outcome":
        return !!answers.outcome;
      case "source":
        return !!answers.source;
      case "resume":
        return !!resume;
      default:
        return true;
    }
  }, [answers, resume, step]);
  const switchLocale = (next: Locale) => {
    setLocale(next);
    if (
      next === "en" &&
      answers.currency === "EUR" &&
      answers.salaryMin === 40000
    )
      setAnswers((a) => ({
        ...a,
        currency: "USD",
        salaryMin: 50000,
        salaryMax: 100000,
      }));
    if (
      next === "es" &&
      answers.currency === "USD" &&
      answers.salaryMin === 50000
    )
      setAnswers((a) => ({
        ...a,
        currency: "EUR",
        salaryMin: 40000,
        salaryMax: 80000,
      }));
  };
  const moveTo = (target: number) => {
    const nextIndex = Math.min(steps.length - 1, Math.max(0, target));
    setDirection(nextIndex >= index ? 1 : -1);
    setIndex(nextIndex);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const next = () => {
    if (!canContinue) return;
    trackProductEvent("onboarding_step_completed", {
      step,
      step_number: index + 1,
      total_steps: steps.length,
    });
    trackProductEvent(`onboarding_step_${index + 1}_completed`, {step_number:index+1});
    moveTo(index + 1);
  };
  // ATS review of the chosen résumé, run once per file when the user reaches that step.
  const atsRun = useRef<{ file: File | null; id: number }>({ file: null, id: 0 });
  const localeRef = useRef(locale);
  useEffect(() => { localeRef.current = locale; });
  useEffect(() => {
    if (step !== "ats" || !resume || atsRun.current.file === resume) return;
    const file = resume;
    const id = atsRun.current.id + 1;
    atsRun.current = { file, id };
    const current = () => atsRun.current.id === id;
    const timers = [700, 1400, 2100].map((ms, stageIndex) => window.setTimeout(() => { if (current()) setAtsStage(stageIndex + 1); }, ms));
    const minimum = new Promise(resolve => window.setTimeout(resolve, 2600));
    queueMicrotask(() => { if (current()) { setAtsStage(0); setAts({ file, review: null, failed: false }); } });
    (async () => {
      try {
        const doc = await (await import("./ats-review/extract")).extractForAts(file, localeRef.current);
        const review = reviewResume(doc, localeRef.current);
        await minimum;
        if (!current()) return;
        setAts({ file, review, failed: false });
        trackProductEvent("onboarding_ats_review", { score: review.score, issues: review.issues.length, top_issue: review.issues[0]?.id ?? "none", tailor_only: needsTailoringOnly(review) });
      } catch {
        await minimum;
        if (!current()) return;
        setAts({ file, review: null, failed: true });
        trackProductEvent("onboarding_ats_review_failed", {});
      }
    })();
    return () => timers.forEach(window.clearTimeout);
  }, [step, resume]);
  const nextRef = useRef(next);
  useEffect(() => { nextRef.current = next; });
  useEffect(() => {
    if (!advanceRequest) return;
    // Runs after the answer is committed, so canContinue is current; a new tap restarts the pause.
    const timer = window.setTimeout(() => nextRef.current(), 320);
    return () => window.clearTimeout(timer);
  }, [advanceRequest]);
  const pickResume = (file: File | null) => {
    if (file) {
      try { resumeFormat(file, locale); }
      catch (reason) { setResume(null); setError((reason as Error).message); return false; }
    }
    setError("");
    setResume(file);
    if(file)trackProductEvent("onboarding_resume_selected",{file_type:file.name.toLowerCase().split(".").pop()||"unknown"});
    return true;
  };
  const finish = async () => {
    if (!resume || finishing.current) return;
    finishing.current=true;
    setSaving(true);
    setError("");
    trackProductEvent("onboarding_completion_started", { total_steps: steps.length });
    try {
      const category = choices.categories.find(
        (x) => x.id === answers.category,
      );
      await completeWebOnboarding({
        answers: {
          ...answers,
          categoryLabel: category ? label(category, locale) : answers.category,
          specialtyLabels: categorySpecialties
            .filter((x) => answers.specialties.includes(x.id))
            .map((x) => label(x, locale)),
        },
        resume,
        locale,
        onUploadAttempt: setUploadAttempt,
        onStage:(stage,attempt)=>{
          setSaveStage(stage);setSaveAttempt(attempt);
          trackProductEvent("onboarding_save_stage",{stage,attempt});
        },
      });
      try { localStorage.removeItem("landeo-onboarding-draft"); } catch { /* Optional draft cleanup must not block navigation. */ }
      trackProductEvent("onboarding_completed", { total_steps: steps.length });
      trackProductEvent("onboarding_step_21_completed", {step_number:21});
      window.location.assign("/app/jobs?welcome=1");
    } catch (reason) {
      const message=reason instanceof Error ? reason.message : t.error;
      const sessionError=!(reason instanceof CvUploadError)&&/sesión ha caducado|session has expired/i.test(message);
      trackProductEvent("onboarding_completion_failed", {
        reason:sessionError?"session":"save",
        stage:reason instanceof OnboardingOperationError?reason.stage:reason instanceof CvUploadError?"file_validation":"unknown",
        error_code:safeErrorCode(reason),
      });
      if(sessionError)setSessionMissing(true);
      else {setError(message);setUploadFailed(reason instanceof CvUploadError||(reason instanceof OnboardingOperationError&&reason.stage==="upload"));}
      setSaving(false);
      setUploadAttempt(0);
      finishing.current=false;
    }
  };
  const renderChoices = (
    items: Choice[],
    selected: string[],
    select: (id: string) => void,
    wide = false,
  ) => (
    <m.div
      className={`onboarding-choice-grid${wide ? " wide" : ""}`}
      variants={choiceListMotion}
      initial="hidden"
      animate="show"
    >
      {items.map((item) => {
        const isSelected = selected.includes(item.id);
        return (
          <m.button
            type="button"
            key={item.id}
            variants={choiceMotion}
            whileHover="hover"
            whileTap={{ scale: 0.975 }}
            className={isSelected ? "selected" : ""}
            aria-pressed={isSelected}
            onClick={() => select(item.id)}
          >
            <m.i
              animate={{
                scale: isSelected ? [1, 0.82, 1.12, 1] : 1,
                rotate: isSelected ? [0, -8, 5, 0] : 0,
              }}
              transition={{ duration: 0.32 }}
            >
              <OnboardingIcon name={item.icon} selected={isSelected} />
            </m.i>
            <span>
              <strong>{label(item, locale)}</strong>
              {subtitle(item, locale) && (
                <small>{subtitle(item, locale)}</small>
              )}
            </span>
            <m.b
              animate={{
                scale: isSelected ? 1.15 : 1,
                opacity: isSelected ? 1 : 0.58,
              }}
            >
              {isSelected ? "●" : "○"}
            </m.b>
          </m.button>
        );
      })}
    </m.div>
  );
  const question = (key: keyof typeof t.titles, children: React.ReactNode) => (
    <>
      <p className="onboarding-eyebrow">
        {String(index + 1).padStart(2, "0")} · LANDEO PROFILE
      </p>
      <h1>{t.titles[key]}</h1>
      <p className="onboarding-lead">{t.subtitles[key]}</p>
      {children}
    </>
  );
  let body: React.ReactNode;
  if (step === "search")
    body = question(
      "search",
      renderChoices(
        choices.search,
        [answers.search],
        (id) => chooseOne("search", id),
        true,
      ),
    );
  else if (step === "priorities")
    body = question(
      "priorities",
      <>
        <p className="selection-note">{t.selectUpTo}</p>
        {renderChoices(choices.priorities, answers.priorities, togglePriority)}
      </>,
    );
  else if (step === "apps")
    body = question(
      "apps",
      renderChoices(
        choices.apps,
        [answers.apps],
        (id) => chooseOne("apps", id),
        true,
      ),
    );
  else if (step === "proof")
    body = <Proof locale={locale} note={t.resultsVary} />;
  else if (step === "role")
    body = question(
      "role",
      <>
        <p className="selection-note">
          {answers.category ? t.selectSpecialty : "1 / 2"}
        </p>
        {renderChoices(choices.categories, [answers.category], chooseCategory)}
        <AnimatePresence>
          {answers.category && (
            <m.div
              id="role-specialties"
              className="specialty-panel"
              tabIndex={-1}
              initial={{ opacity: 0, height: 0, y: -12 }}
              animate={{ opacity: 1, height: "auto", y: 0 }}
              exit={{ opacity: 0, height: 0, y: -8 }}
              transition={{ duration: 0.3 }}
            >
              <m.span
                className="specialty-cue"
                animate={{ y: [0, 4, 0] }}
                transition={{ duration: 1.15, repeat: Infinity }}
              >
                ↓
              </m.span>
              <h2>{t.selectSpecialty}</h2>
              <m.div
                className="specialty-chips"
                variants={choiceListMotion}
                initial="hidden"
                animate="show"
              >
                {categorySpecialties.map((item) => {
                  const isSelected = answers.specialties.includes(item.id);
                  return (
                    <m.button
                      type="button"
                      variants={choiceMotion}
                      whileTap={{ scale: 0.94 }}
                      key={item.id}
                      className={isSelected ? "selected" : ""}
                      onClick={() => toggleSpecialty(item.id)}
                    >
                      {isSelected && "✓ "}
                      {label(item, locale)}
                    </m.button>
                  );
                })}
              </m.div>
            </m.div>
          )}
        </AnimatePresence>
      </>,
    );
  else if (step === "experience")
    body = question(
      "experience",
      renderChoices(choices.experience, [answers.experience], (id) =>
        chooseOne("experience", id),
      ),
    );
  else if (step === "city")
    body = question(
      "city",
      <div className="city-picker">
        <m.div
          className="city-search"
          animate={{
            borderColor: cityOpen ? "#3b7f5a" : "#dde4dd",
            boxShadow: cityOpen
              ? "0 14px 36px rgba(36, 92, 64, 0.13)"
              : "0 9px 24px rgba(36, 92, 64, 0.07)",
          }}
        >
          <span>⌕</span>
          <input
            value={answers.city}
            onFocus={() => setCityOpen(true)}
            onBlur={() => window.setTimeout(() => setCityOpen(false), 120)}
            onChange={(e) => {
              setAnswers((current) => ({
                ...current,
                city: e.target.value,
                workAuthorization: "",
              }));
              setCityOpen(true);
            }}
            placeholder={t.cityPlaceholder}
            autoComplete="off"
            role="combobox"
            aria-expanded={cityOpen}
            aria-controls="city-suggestions"
          />
        </m.div>
        <AnimatePresence>
          {cityOpen && (
            <m.div
              id="city-suggestions"
              className="city-suggestions"
              role="listbox"
              initial={{ opacity: 0, y: -10, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.99 }}
            >
              {cityLoading ? (
                <p>
                  {locale === "es"
                    ? "Buscando ciudades del mundo…"
                    : "Searching cities worldwide…"}
                </p>
              ) : normalizeSearch(answers.city).length < 2 ? (
                <p>
                  {locale === "es"
                    ? "Escribe al menos dos letras."
                    : "Type at least two letters."}
                </p>
              ) : cityResults.length ? (
                cityResults.map((city, position) => {
                  const value = `${city.n}, ${city.c}`;
                  return (
                    <m.button
                      type="button"
                      role="option"
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: position * 0.025 }}
                      aria-selected={answers.city === value}
                      key={`${city.n}-${city.cc}`}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setAnswers((current) => ({
                          ...current,
                          city: value,
                          workAuthorization: "",
                        }));
                        setCityOpen(false);
                      }}
                    >
                      <i>⌖</i>
                      <span>
                        <strong>{city.n}</strong>
                        <small>{city.c}</small>
                      </span>
                      <b>↵</b>
                    </m.button>
                  );
                })
              ) : (
                <p>
                  {locale === "es"
                    ? "No encontramos coincidencias, pero puedes usar la ubicación escrita."
                    : "No matches found, but you can use the location you entered."}
                </p>
              )}
              <a
                href="https://www.geonames.org/"
                target="_blank"
                rel="noreferrer"
              >
                GeoNames
              </a>
            </m.div>
          )}
        </AnimatePresence>
      </div>,
    );
  else if (step === "authorization") {
    const country = selectedCountry(answers.city);
    body = (
      <>
        <p className="onboarding-eyebrow">
          {String(index + 1).padStart(2, "0")} · LANDEO PROFILE
        </p>
        <h1>
          {locale === "es"
            ? `¿Puedes trabajar legalmente en ${country || "el país seleccionado"}?`
            : `Can you legally work in ${country || "the selected country"}?`}
        </h1>
        <p className="onboarding-lead">{t.subtitles.authorization}</p>
        <div className="authorization-market">
          <span aria-hidden="true">◎</span>
          <div>
            <small>{locale === "es" ? "MERCADO OBJETIVO" : "TARGET MARKET"}</small>
            <strong>{country || answers.city}</strong>
          </div>
        </div>
        {renderChoices(
          authorizationChoices(answers.city, locale),
          [answers.workAuthorization],
          (id) => chooseOne("workAuthorization", id),
          true,
        )}
      </>
    );
  }
  else if (step === "salary")
    body = question(
      "salary",
      <Salary locale={locale} answers={answers} setAnswers={setAnswers} />,
    );
  else if (step === "goal")
    body = question(
      "goal",
      renderChoices(
        choices.goals,
        [answers.goal],
        (id) => chooseOne("goal", id),
        true,
      ),
    );
  else if (step === "goalProof")
    body = <GoalProof locale={locale} note={t.resultsVary} />;
  else if (step === "interviews")
    body = question(
      "interviews",
      <m.div
        className="interview-target"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <output>
          <AnimatePresence mode="popLayout" initial={false}>
            <m.span
              key={answers.interviews}
              initial={{ opacity: 0, y: 12, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.9 }}
            >
              {answers.interviews}
            </m.span>
          </AnimatePresence>
          <small>
            {locale === "es" ? "entrevistas / semana" : "interviews / week"}
          </small>
        </output>
        <input
          aria-label={t.titles.interviews}
          type="range"
          min="1"
          max="8"
          value={answers.interviews}
          onChange={(e) => setOne("interviews", Number(e.target.value))}
        />
        <div className="range-axis">
          <span>1</span>
          <span>4</span>
          <span>8</span>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <m.p
            key={ambitious ? "ambitious" : "realistic"}
            className={ambitious ? "ambitious" : "realistic"}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
          >
            {ambitious ? "↗" : "✓"} {ambitious ? t.difficult : t.realistic}
          </m.p>
        </AnimatePresence>
      </m.div>,
    );
  else if (step === "deadline")
    body = question(
      "deadline",
      renderChoices(choices.deadlines, [answers.deadline], (id) =>
        chooseOne("deadline", id),
      ),
    );
  else if (step === "feasibility")
    body = (
      <Feasibility
        locale={locale}
        interviews={answers.interviews}
        deadline={answers.deadline}
        ambitious={ambitious}
        category={answers.category}
        specialties={answers.specialties}
      />
    );
  else if (step === "blocker")
    body = question(
      "blocker",
      renderChoices(
        choices.blockers,
        [answers.blocker],
        (id) => chooseOne("blocker", id),
        true,
      ),
    );
  else if (step === "outcome")
    body = question(
      "outcome",
      renderChoices(
        choices.outcomes,
        [answers.outcome],
        (id) => chooseOne("outcome", id),
        true,
      ),
    );
  else if (step === "potential")
    body = <Potential locale={locale} answers={answers} />;
  else if (step === "source")
    body = question(
      "source",
      renderChoices(choices.sources, [answers.source], (id) =>
        chooseOne("source", id),
      ),
    );
  else if (step === "promo")
    body = question(
      "promo",
      <m.div
        className="promo-card"
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
      >
        <label>
          <m.span
            animate={{
              rotate: answers.promoCode ? [0, -8, 8, 0] : 0,
              scale: answers.promoCode ? 1.08 : 1,
            }}
          >
            ✦
          </m.span>
          <input
            value={answers.promoCode}
            maxLength={40}
            onChange={(e) =>
              setOne(
                "promoCode",
                e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""),
              )
            }
            placeholder={t.promoPlaceholder}
          />
        </label>
        <p>{t.promoHelp}</p>
      </m.div>,
    );
  else if (step === "ats") {
    const review = ats?.file === resume ? ats?.review : null;
    const es = locale === "es";
    body = question(
      "ats",
      <div className={atsStyles.embed}>
        {ats?.file === resume && ats?.failed ? (
          <p className="onboarding-lead">{es ? "No hemos podido revisar este archivo (pasa con algunos PDF escaneados y con .doc). Lo usaremos igualmente para tus candidaturas." : "We couldn't review this file (it happens with some scanned PDFs and .doc files). We'll still use it for your applications."}</p>
        ) : review ? (
          <>
            <AtsFindings review={review} locale={locale} />
            {needsTailoringOnly(review) ? (
              <p className={atsStyles.embedNote}>{es ? "Tu CV está listo para tus candidaturas." : "Your résumé is ready for your applications."}</p>
            ) : (
              <div className={atsStyles.embedNote}>
                <p>{es ? "Cada candidatura se envía con este CV. Puedes arreglarlo y subirlo de nuevo ahora, o seguir y cambiarlo cuando quieras desde tu perfil." : "Every application is sent with this résumé. You can fix it and upload it again now, or continue and change it any time from your profile."}</p>
                <button type="button" onClick={() => { trackProductEvent("onboarding_ats_reupload", { score: review.score }); moveTo(steps.indexOf("resume")); }}>
                  {es ? "Subir otra versión" : "Upload another version"}
                </button>
              </div>
            )}
          </>
        ) : (
          <AtsScanning locale={locale} stage={atsStage} />
        )}
      </div>,
    );
  }
  else if (step === "resume")
    body = question(
      "resume",
      <>
      <ol className="resume-steps">
        <li className={resume ? "done" : "current"}><span>{resume ? "✓" : "1"}</span>{locale === "es" ? "Elige tu CV" : "Choose your résumé"}</li>
        <li className={resume ? "current" : ""}><span>2</span>{locale === "es" ? "Pulsa «Continuar»" : "Tap “Continue”"}</li>
        <li><span>3</span>{locale === "es" ? "Creamos tu perfil" : "We build your profile"}</li>
      </ol>
      <m.div
        className={`resume-drop${resume ? " selected" : ""}`}
        animate={{ scale: resume ? [1, 0.985, 1] : 1 }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); pickResume(e.dataTransfer.files?.[0] ?? null); }}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".pdf,.doc,.docx"
          onChange={(e) => { if (!pickResume(e.target.files?.[0] ?? null)) e.target.value = ""; }}
        />
        <m.button
          type="button"
          whileHover={{ y: -2 }}
          whileTap={{ scale: 0.985 }}
          onClick={() => fileRef.current?.click()}
        >
          <m.i
            animate={{
              scale: resume ? [1, 0.75, 1.12, 1] : 1,
              rotate: resume ? [0, -10, 0] : 0,
            }}
          >
            {resume ? "✓" : "↑"}
          </m.i>
          <strong>{resume ? resume.name : t.upload}</strong>
          <small>
            {resume
              ? `${Math.max(1, Math.round(resume.size / 1024))} KB · ${t.replace}`
              : t.resumeHelp}
          </small>
        </m.button>
      </m.div>
      </>,
    );
  else body = <Welcome locale={locale} />;
  const reportReady=reportDescription.trim().length>=10;
  const supportHref = `mailto:soporte@getlandeo.com?subject=${encodeURIComponent(locale === "es" ? "Problema durante el onboarding de Landeo" : "Problem during Landeo onboarding")}&body=${encodeURIComponent(locale === "es" ? `Hola, he encontrado un problema en el paso ${index + 1} del onboarding.\n\nDescripción:\n${reportDescription.trim()}\n\nMensaje técnico:\n${error||"Sin mensaje visible"}` : `Hi, I found a problem on step ${index + 1} of onboarding.\n\nDescription:\n${reportDescription.trim()}\n\nTechnical message:\n${error||"No visible message"}`)}`;
  if (sessionMissing) {
    return (
      <main className="onboarding-page onboarding-v2 onboarding-checking" role="alert" aria-live="polite">
        <div><span aria-hidden="true">↗</span>
          <h1>{locale === "es" ? "Vuelve a entrar para continuar" : "Sign in again to continue"}</h1>
          <p>{locale === "es" ? "Hemos guardado tus respuestas en este dispositivo. Inicia sesión y volverás al onboarding sin empezar de cero." : "Your answers are saved on this device. Sign in and you’ll return to onboarding without starting over."}</p>
          <Link className="button button-primary" href="/login?next=/onboarding">{locale === "es" ? "Iniciar sesión" : "Sign in"} →</Link>
        </div>
      </main>
    );
  }
  if (!completionChecked) {
    return (
      <main className="onboarding-page onboarding-v2 onboarding-checking" role="status" aria-live="polite">
        <div><span aria-hidden="true">↻</span><p>{completionError
          ? locale === "es" ? "No hemos podido comprobar tu perfil. Tus respuestas guardadas siguen intactas." : "We couldn't check your profile. Your saved answers are unchanged."
          : locale === "es" ? "Preparando tu experiencia…" : "Preparing your experience…"}</p>
          {completionError && <button className="button button-primary" onClick={() => window.location.reload()}>{locale === "es" ? "Reintentar" : "Try again"}</button>}
        </div>
      </main>
    );
  }
  return (
    <LazyMotion features={domAnimation}>
      <MotionConfig reducedMotion="user">
        <main className="onboarding-page onboarding-v2">
          <header>
            <Brand />
            <div className="onboarding-header-meta">
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={index}
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                >
                  {t.step} {index + 1} {t.of} {steps.length}
                </m.span>
              </AnimatePresence>
              <button
                type="button"
                className="onboarding-report-link"
                onClick={() => setReportOpen(true)}
                title={
                  locale === "es" ? "Informar de un error" : "Report an issue"
                }
              >
                <i>?</i>
                <b>
                  {locale === "es" ? "Informar de un error" : "Report an issue"}
                </b>
              </button>
              <div
                className="language-switcher"
                role="group"
                aria-label={t.language}
              >
                <button
                  type="button"
                  className={locale === "es" ? "active" : ""}
                  onClick={() => switchLocale("es")}
                >
                  ES
                </button>
                <i />
                <button
                  type="button"
                  className={locale === "en" ? "active" : ""}
                  onClick={() => switchLocale("en")}
                >
                  EN
                </button>
              </div>
              <Link href="/">{t.exit}</Link>
            </div>
          </header>
          <div
            className="onboarding-motion-progress"
            role="progressbar"
            aria-label={
              locale === "es"
                ? "Progreso del onboarding"
                : "Onboarding progress"
            }
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={index + 1}
          >
            <m.span
              initial={false}
              animate={{ scaleX: (index + 1) / steps.length }}
              transition={{ type: "spring", stiffness: 150, damping: 24 }}
            />
          </div>
          <section className={`onboarding-panel step-${step}`}>
            <AnimatePresence mode="wait" initial={false} custom={direction}>
              <m.div
                key={step}
                className="onboarding-step-content"
                custom={direction}
                variants={stepMotion}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                {body}
                {saving && <p role="status" aria-live="polite">{uploadAttempt > 3
                  ? (locale === "es" ? `La conexión directa no ha respondido. Probando una vía alternativa (${uploadAttempt-3}/2)…` : `The direct connection did not respond. Trying an alternative route (${uploadAttempt-3}/2)…`)
                  : uploadAttempt > 1
                  ? (locale === "es" ? `La subida se ha interrumpido. Reintentando CV (${uploadAttempt}/3)…` : `Upload interrupted. Retrying résumé (${uploadAttempt}/3)…`)
                  : uploadAttempt === 1 ? (locale === "es" ? "Subiendo tu CV…" : "Uploading your résumé…")
                  : saveStage === "session" ? (locale === "es" ? "Comprobando tu sesión…" : "Checking your session…")
                  : (locale === "es" ? `Guardando tu perfil${saveAttempt > 1 ? " · reintentando" : ""}… Tu CV ya está subido; no cierres esta página.` : `Saving your profile${saveAttempt > 1 ? " · retrying" : ""}… Your résumé is uploaded; keep this page open.`)}</p>}
                {error && (
                  <m.p
                    className="onboarding-error"
                    role="alert"
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                  >
                    {error}{" "}
                    <button type="button" onClick={() => setReportOpen(true)}>
                      {locale === "es"
                        ? "Explícanos qué ha pasado"
                        : "Tell us what happened"}
                    </button>
                    {uploadFailed && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          trackProductEvent("onboarding_resume_reselect_after_failure", {});
                          setResume(null);
                          setError("");
                          setUploadFailed(false);
                          if (fileRef.current) fileRef.current.value = "";
                          moveTo(steps.indexOf("resume"));
                        }}
                      >
                        {locale === "es" ? "Subir otro archivo" : "Upload a different file"}
                      </button>
                    )}
                  </m.p>
                )}
              </m.div>
            </AnimatePresence>
            <div className="onboarding-actions">
              <m.button
                type="button"
                whileHover={{ x: -2 }}
                whileTap={{ scale: 0.96 }}
                disabled={index === 0 || saving}
                onClick={() => moveTo(index - 1)}
              >
                ← {t.back}
              </m.button>
              {step === "welcome" ? (
                <m.button
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.97 }}
                  className="button button-primary"
                  disabled={saving}
                  onClick={finish}
                >
                  {saving ? t.saving : error ? (locale === "es" ? "Reintentar →" : "Retry →") : `${t.finish} →`}
                </m.button>
              ) : (
                <div>
                  {step === "promo" && (
                    <m.button
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      className="skip-button"
                      onClick={() => {
                        setOne("promoCode", "");
                        trackProductEvent("onboarding_step_completed",{step,step_number:index+1,total_steps:steps.length,skipped:true});
                        trackProductEvent(`onboarding_step_${index+1}_completed`,{step_number:index+1,skipped:true});
                        moveTo(index + 1);
                      }}
                    >
                      {t.skip}
                    </m.button>
                  )}
                  {!(autoAdvanceSteps.has(step) && !canContinue) && <m.button
                    type="button"
                    whileHover={canContinue ? { y: -2 } : {}}
                    whileTap={canContinue ? { scale: 0.97 } : {}}
                    className="button button-primary"
                    disabled={!canContinue || saving}
                    onClick={next}
                  >
                    {step === "resume" && !resume ? (locale === "es" ? "Primero elige tu CV" : "Choose your résumé first") : `${t.continue} →`}
                  </m.button>}
                </div>
              )}
            </div>
          </section>
          <AnimatePresence>
            {reportOpen && (
              <m.div className="onboarding-report-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onMouseDown={event=>{if(event.currentTarget===event.target)setReportOpen(false)}}>
                <m.div className="onboarding-report-dialog" role="dialog" aria-modal="true" aria-labelledby="onboarding-report-title" initial={{opacity:0,y:16,scale:.98}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:10,scale:.98}}>
                  <button type="button" className="onboarding-report-close" aria-label={locale==="es"?"Cerrar":"Close"} onClick={()=>setReportOpen(false)}>×</button>
                  <small>{locale==="es"?"SOPORTE DE LANDEO":"LANDEO SUPPORT"}</small>
                  <h2 id="onboarding-report-title">{locale==="es"?"Cuéntanos qué ha ocurrido":"Tell us what happened"}</h2>
                  <p>{locale==="es"?"Indica qué estabas haciendo, qué botón pulsaste y si estabas usando móvil u ordenador. No incluyas contraseñas.":"Tell us what you were doing, which button you pressed, and whether you were on mobile or desktop. Do not include passwords."}</p>
                  {error && <code>{locale==="es"?"Referencia técnica":"Technical reference"}: {error}</code>}
                  <label htmlFor="onboarding-report-description">{locale==="es"?"Descripción del problema":"Problem description"}</label>
                  <textarea id="onboarding-report-description" value={reportDescription} onChange={event=>setReportDescription(event.target.value)} maxLength={1200} rows={5} placeholder={locale==="es"?"Por ejemplo: seleccioné mi CV en PDF desde un móvil Android y el error apareció al pulsar Encontrar empleo…":"For example: I selected my PDF résumé on an Android phone and the error appeared after pressing Find jobs…"} />
                  <div className="onboarding-report-actions">
                    <button type="button" onClick={()=>setReportOpen(false)}>{locale==="es"?"Cancelar":"Cancel"}</button>
                    <a href={reportReady?supportHref:undefined} aria-disabled={!reportReady} onClick={event=>{if(!reportReady)event.preventDefault()}}>{locale==="es"?"Abrir correo con la explicación":"Open email with details"}</a>
                  </div>
                  {!reportReady && <em>{locale==="es"?"Escribe al menos 10 caracteres para que podamos entender el problema.":"Write at least 10 characters so we can understand the problem."}</em>}
                </m.div>
              </m.div>
            )}
          </AnimatePresence>
        </main>
      </MotionConfig>
    </LazyMotion>
  );
}

/** Counts towards the new amount instead of swapping it. */
function AnimatedMoney({ value, currency, locale }: { value: number; currency: string; locale: Locale }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const controls = animate(from.current, value, {
      duration: 0.38,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (current) => setShown(Math.round(current / 500) * 500),
    });
    from.current = value;
    return () => controls.stop();
  }, [value]);
  return <>{money(shown, currency, locale)}</>;
}
// Decorative bell curve behind the slider (not market data): bars inside the chosen range light up.
const salaryBars = Array.from({ length: 28 }, (_, position) => {
  const center = ((position + 0.5) / 28) * 300000;
  const weight = Math.exp(-(Math.log(center / 60000) ** 2) / (2 * 0.5 ** 2));
  return { center, height: 14 + 86 * weight };
});

function Salary({
  locale,
  answers,
  setAnswers,
}: {
  locale: Locale;
  answers: Answers;
  setAnswers: React.Dispatch<React.SetStateAction<Answers>>;
}) {
  const t = copy[locale],
    ceiling = 300000,
    min = Math.min(answers.salaryMin, answers.salaryMax - 5000),
    max = Math.max(answers.salaryMax, min + 5000);
  return (
    <m.div
      className="salary-card"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      <div className="salary-toolbar">
        <label>
          {t.currency}
          <select
            value={answers.currency}
            onChange={(e) =>
              setAnswers((a) => ({ ...a, currency: e.target.value }))
            }
          >
            <option>EUR</option>
            <option>USD</option>
            <option>GBP</option>
            <option>MXN</option>
          </select>
        </label>
      </div>
      <div className="salary-values">
        <div>
          <small>{t.minimum}</small>
          <strong>
            <AnimatedMoney value={min} currency={answers.currency} locale={locale} />
          </strong>
        </div>
        <span>—</span>
        <div>
          <small>{t.maximum}</small>
          <strong>
            <AnimatedMoney value={max} currency={answers.currency} locale={locale} />
          </strong>
        </div>
      </div>
      <div className="salary-histogram" aria-hidden="true">
        {salaryBars.map((bar, position) => {
          const inRange = bar.center >= min && bar.center <= max;
          return (
            <m.i
              key={bar.center}
              className={inRange ? "in-range" : ""}
              initial={{ scaleY: 0 }}
              animate={{ scaleY: (inRange ? bar.height : bar.height * 0.72) / 100 }}
              transition={{ type: "spring", stiffness: 300, damping: 24, delay: position * 0.012 }}
            />
          );
        })}
      </div>
      <div className="dual-range">
        <m.div
          className="dual-range-fill"
          animate={{
            left: `${(min / ceiling) * 100}%`,
            right: `${100 - (max / ceiling) * 100}%`,
          }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
        />
        <input
          aria-label={t.minimum}
          type="range"
          min="0"
          max={ceiling - 5000}
          step="5000"
          value={min}
          onChange={(e) =>
            setAnswers((a) => ({
              ...a,
              salaryMin: Math.min(Number(e.target.value), a.salaryMax - 5000),
            }))
          }
        />
        <input
          aria-label={t.maximum}
          type="range"
          min="5000"
          max={ceiling}
          step="5000"
          value={max}
          onChange={(e) =>
            setAnswers((a) => ({
              ...a,
              salaryMax: Math.max(Number(e.target.value), a.salaryMin + 5000),
            }))
          }
        />
      </div>
      <div className="range-axis">
        <span>{money(0, answers.currency, locale)}</span>
        <span>{money(ceiling, answers.currency, locale)}</span>
      </div>
      <p>
        <strong>
          {locale === "es" ? "Tu rango salarial" : "Your salary range"}
        </strong>
        {locale === "es"
          ? `Buscaremos puestos de ${money(min, answers.currency, locale)} a ${money(max, answers.currency, locale)} al año.`
          : `We’ll look for roles paying ${money(min, answers.currency, locale)}–${money(max, answers.currency, locale)} per year.`}
      </p>
    </m.div>
  );
}

function Proof({ locale, note }: { locale: Locale; note: string }) {
  return (
    <div className="validation-screen">
      <m.span
        className="validation-icon"
        initial={{ opacity: 0, scale: 0.45, rotate: -18 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 230, damping: 16 }}
      >
        ↗
      </m.span>
      <p className="onboarding-eyebrow">
        {locale === "es"
          ? "MÁS OPORTUNIDADES RELEVANTES"
          : "MORE RELEVANT OPPORTUNITIES"}
      </p>
      <h1>
        {locale === "es"
          ? "Consigue hasta 3× más oportunidades de entrevista"
          : "Get up to 3× more interview opportunities"}
      </h1>
      <p className="onboarding-lead">
        {locale === "es"
          ? "Landeo concentra tu esfuerzo en vacantes compatibles y reduce el trabajo repetitivo."
          : "Landeo focuses your effort on compatible roles and removes repetitive work."}
      </p>
      <div className="comparison-chart">
        <div>
          <strong>
            {locale === "es" ? "Búsqueda tradicional" : "Traditional search"}
          </strong>
          <m.i
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            style={{ height: "30%", transformOrigin: "bottom" }}
          >
            1×
          </m.i>
        </div>
        <div className="active">
          <strong>Landeo</strong>
          <m.i
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{
              duration: 0.72,
              delay: 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ height: "88%", transformOrigin: "bottom" }}
          >
            3×
          </m.i>
        </div>
      </div>
      <small className="claim-note">{note}</small>
    </div>
  );
}
function GoalProof({ locale, note }: { locale: Locale; note: string }) {
  return (
    <div className="validation-screen">
      <m.span
        className="validation-icon"
        initial={{ opacity: 0, scale: 0.45, rotate: -20 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 230, damping: 16 }}
      >
        ✦
      </m.span>
      <p className="onboarding-eyebrow">
        {locale === "es"
          ? "TU OBJETIVO, CON UN SISTEMA"
          : "YOUR GOAL, WITH A SYSTEM"}
      </p>
      <h1>
        {locale === "es"
          ? "Más candidaturas relevantes. Muchas más posibilidades de conversación."
          : "More relevant applications. Far more chances to start a conversation."}
      </h1>
      <div
        className="impact-graph"
        aria-label={
          locale === "es"
            ? "Comparación entre búsqueda tradicional y Landeo"
            : "Traditional job search compared with Landeo"
        }
      >
        <div className="graph-grid">
          <i />
          <i />
          <i />
          <i />
        </div>
        <div className="impact-column traditional">
          <b>1×</b>
          <m.span
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            style={{ transformOrigin: "bottom" }}
          />
          <strong>
            {locale === "es" ? "Búsqueda tradicional" : "Traditional search"}
          </strong>
        </div>
        <div className="impact-column landeo">
          <m.em
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: [1, 1.06, 1] }}
            transition={{
              opacity: { delay: 0.68, duration: 0.2 },
              scale: { delay: 0.68, duration: 1.5, repeat: Infinity },
            }}
          >
            +200%
          </m.em>
          <b>3×</b>
          <m.span
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{
              duration: 0.75,
              delay: 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ transformOrigin: "bottom" }}
          />
          <strong>Landeo</strong>
        </div>
      </div>
      <p className="onboarding-lead">
        {locale === "es"
          ? "Landeo mantiene tu perfil listo, descubre más vacantes compatibles y elimina pasos repetitivos para que puedas avanzar mucho más rápido."
          : "Landeo keeps your profile ready, finds more compatible roles and removes repetitive steps so you can move much faster."}
      </p>
      <small className="claim-note">{note}</small>
    </div>
  );
}
function Feasibility({
  locale,
  interviews,
  deadline,
  ambitious,
  category,
  specialties,
}: {
  locale: Locale;
  interviews: number;
  deadline: string;
  ambitious: boolean;
  category: string;
  specialties: string[];
}) {
  const horizon = deadline.split("-")[0] || "3";
  const companies = routeCompanies[category] ?? routeCompanies.default;
  const targetRoles = specialties.length
    ? specialties
        .slice(0, 2)
        .map((value) => value.replace(/-/g, " "))
        .join(" · ")
    : locale === "es"
      ? "Puestos compatibles"
      : "Matching roles";
  return (
    <div className="validation-screen feasibility-screen">
      <m.span
        className="validation-icon"
        initial={{ opacity: 0, scale: 0.45 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: "spring", stiffness: 230, damping: 16 }}
      >
        {ambitious ? "↗" : "✓"}
      </m.span>
      <p className="onboarding-eyebrow">
        {ambitious
          ? locale === "es"
            ? "UN OBJETIVO AMBICIOSO"
            : "AN AMBITIOUS TARGET"
          : locale === "es"
            ? "UN OBJETIVO REALISTA"
            : "A REALISTIC TARGET"}
      </p>
      <h1>
        {ambitious
          ? locale === "es"
            ? `${interviews} entrevistas por semana será difícil, pero Landeo puede ayudarte a acercarte.`
            : `${interviews} interviews a week will be difficult, but Landeo can help you get closer.`
          : locale === "es"
            ? `${interviews} entrevistas por semana en ${horizon} meses es un objetivo factible.`
            : `${interviews} interviews a week within ${horizon} months is a feasible target.`}
      </h1>
      <p className="onboarding-lead">
        {ambitious
          ? locale === "es"
            ? "Necesitarás ampliar el volumen sin perder relevancia. Landeo automatiza la búsqueda y la parte repetitiva para sostener ese ritmo."
            : "You’ll need more volume without losing relevance. Landeo automates discovery and repetitive application work to support that pace."
          : locale === "es"
            ? "Un proceso constante, buenas coincidencias y seguimiento claro te ayudarán a mantener el ritmo."
            : "A consistent process, strong matches and clear tracking can help you keep the pace."}
      </p>
      <div className="job-route-map">
        {[0, 1, 2, 3].map((position) => (
          <m.span
            aria-hidden="true"
            className={`route-connector route-${position + 1}`}
            key={position}
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: 1 }}
            transition={{ duration: 0.65, delay: 0.18 + position * 0.09 }}
          />
        ))}
        <m.div
          className="route-profile"
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.08, type: "spring", stiffness: 190, damping: 18 }}
        >
          <p>
            <small>{locale === "es" ? "TU OBJETIVO" : "YOUR TARGET"}</small>
            <strong>
              {interviews} {locale === "es" ? "entrevistas por semana" : "interviews per week"}
            </strong>
          </p>
          <p>
            <small>{locale === "es" ? "ROLES OBJETIVO" : "TARGET ROLES"}</small>
            <strong className="route-role">{targetRoles}</strong>
          </p>
          <p>
            <small>{locale === "es" ? "RITMO" : "PACE"}</small>
            <strong>
              {ambitious
                ? locale === "es" ? "Ambicioso" : "Ambitious"
                : locale === "es" ? "Realista" : "Realistic"}
            </strong>
          </p>
        </m.div>
        {companies.map(([name, logo, match], position) => (
          <m.article
            className={`route-company company-${position + 1}`}
            key={name}
            initial={{ opacity: 0, scale: 0.82, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: [0, -3, 0] }}
            transition={{
              opacity: { delay: 0.48 + position * 0.1, duration: 0.25 },
              scale: { delay: 0.48 + position * 0.1, type: "spring" },
              y: { delay: 0.9 + position * 0.12, duration: 2.4, repeat: Infinity },
            }}
          >
            <img src={logo} alt="" />
            <span>
              <strong>{name}</strong>
              <small>{match}% match</small>
            </span>
          </m.article>
        ))}
      </div>
      <small className="claim-note">
        {locale === "es"
          ? "Vista ilustrativa de cómo Landeo conecta tu perfil con oportunidades. No garantiza entrevistas ni contrataciones."
          : "Illustrative view of how Landeo connects your profile with opportunities. Interviews and offers are not guaranteed."}
      </small>
    </div>
  );
}
function Potential({ locale, answers }: { locale: Locale; answers: Answers }) {
  const companies = routeCompanies[answers.category] ?? routeCompanies.default;
  const category = choices.categories.find((item) => item.id === answers.category);
  const selectedSpecialties = (specialties[answers.category] ?? [])
    .filter((item) => answers.specialties.includes(item.id))
    .slice(0, 2)
    .map((item) => label(item, locale));
  const selectedPriorities = choices.priorities
    .filter((item) => answers.priorities.includes(item.id))
    .slice(0, 2)
    .map((item) => label(item, locale));
  return (
    <div className="validation-screen potential-screen">
      <m.span
        className="validation-icon"
        initial={{ opacity: 0, scale: 0.4, rotate: -25 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 220, damping: 15 }}
      >
        ★
      </m.span>
      <p className="onboarding-eyebrow">
        {locale === "es"
          ? "TU PLAN ESTÁ CASI LISTO"
          : "YOUR PLAN IS ALMOST READY"}
      </p>
      <h1>
        {locale === "es"
          ? "Tienes un gran potencial. Puedes superar tu objetivo con Landeo."
          : "You have great potential. You can crush your goal with Landeo."}
      </h1>
      <p className="onboarding-lead">
        {locale === "es"
          ? "Tu perfil, tus preferencias y un proceso constante forman una combinación poderosa."
          : "Your profile, preferences and a consistent process are a powerful combination."}
      </p>
      <m.div
        className="potential-dashboard"
        initial={{ opacity: 0, y: 14, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="potential-dashboard-bar">
          <span><i /> LANDEO MATCH</span>
          <b>{locale === "es" ? "Plan personalizado" : "Personalized plan"}</b>
        </div>
        <div className="potential-dashboard-grid">
          <m.section
            className="potential-preferences"
            initial="hidden"
            animate="show"
            variants={{
              hidden: {},
              show: { transition: { staggerChildren: 0.07, delayChildren: 0.14 } },
            }}
          >
            <small>{locale === "es" ? "TUS PREFERENCIAS" : "YOUR PREFERENCES"}</small>
            {[
              ["◎", locale === "es" ? "Rol objetivo" : "Target role", category ? label(category, locale) : "—"],
              ["✦", locale === "es" ? "Especialidades" : "Specializations", selectedSpecialties.join(" · ") || "—"],
              ["⌖", locale === "es" ? "Ubicación" : "Location", answers.city || "—"],
              ["↗", locale === "es" ? "Rango objetivo" : "Target range", `${money(answers.salaryMin, answers.currency, locale)}–${money(answers.salaryMax, answers.currency, locale)}`],
            ].map(([icon, title, value]) => (
              <m.div
                key={title}
                variants={{
                  hidden: { opacity: 0, x: -12 },
                  show: { opacity: 1, x: 0 },
                }}
              >
                <i>{icon}</i>
                <span><small>{title}</small><strong>{value}</strong></span>
              </m.div>
            ))}
            {selectedPriorities.length > 0 && (
              <m.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}>
                {selectedPriorities.map((item) => <b key={item}>{item}</b>)}
              </m.p>
            )}
          </m.section>
          <section className="potential-matches">
            <div className="potential-matches-heading">
              <span>
                <small>{locale === "es" ? "OPORTUNIDADES PRIORIZADAS" : "PRIORITIZED OPPORTUNITIES"}</small>
                <strong>{locale === "es" ? "Mejores coincidencias" : "Best matches"}</strong>
              </span>
              <m.i
                aria-hidden="true"
                animate={{ opacity: [0.35, 1, 0.35], scale: [0.9, 1.08, 0.9] }}
                transition={{ duration: 1.8, repeat: Infinity }}
              />
            </div>
            <div className="potential-match-list">
              {companies.slice(0, 3).map(([name, logo, match], position) => (
                <m.article
                  key={name}
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.28 + position * 0.13, duration: 0.32 }}
                >
                  <img src={logo} alt="" />
                  <span>
                    <strong>{name}</strong>
                    <small>{selectedSpecialties[position % Math.max(selectedSpecialties.length, 1)] || (locale === "es" ? "Rol compatible" : "Matching role")}</small>
                    <em><m.i initial={{ scaleX: 0 }} animate={{ scaleX: match / 100 }} transition={{ delay: 0.52 + position * 0.13, duration: 0.72, ease: [0.22, 1, 0.36, 1] }} /></em>
                  </span>
                  <b>{match}%</b>
                </m.article>
              ))}
            </div>
            <m.div
              className="potential-scan-line"
              aria-hidden="true"
              animate={{ y: [0, 184, 0], opacity: [0, 0.7, 0] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: "easeInOut" }}
            />
          </section>
        </div>
      </m.div>
      <small className="claim-note">
        {locale === "es"
          ? "Empresas y porcentajes mostrados como ejemplo visual de tus preferencias."
          : "Companies and percentages are an illustrative preview of your preferences."}
      </small>
    </div>
  );
}
function Welcome({ locale }: { locale: Locale }) {
  return (
    <div className="welcome-screen">
      <UnlockedBriefcase className="welcome-briefcase" />
      <p className="onboarding-eyebrow">
        {locale === "es"
          ? "PERFIL COMPLETADO · BIENVENIDO A LANDEO"
          : "PROFILE COMPLETE · WELCOME TO LANDEO"}
      </p>
      <h1>
        {locale === "es"
          ? "Tu búsqueda de empleo acaba de cambiar."
          : "Your job search just changed."}
      </h1>
      <FirstMonthRoadmap locale={locale} />
    </div>
  );
}
