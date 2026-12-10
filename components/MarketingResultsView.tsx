"use client";
/* eslint-disable react-hooks/set-state-in-effect -- Restores the edited sample week from localStorage and anchors it to the current week after hydration. */

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { AnimatePresence, animate, m, useReducedMotion } from "motion/react";
import styles from "./marketing-results.module.css";

/**
 * Marketing-only results screen: CVs sent, replies and the interviews booked
 * this week, as a Mon–Fri calendar. All data is fictional.
 *
 * Open with ?edit=1 to add or remove interviews. Edits are kept in this
 * browser (localStorage), so the plain URL shows them without the editor.
 */

type InterviewKind = "Intro call" | "Technical" | "Hiring manager" | "Final round";
type Medium = "Google Meet" | "Zoom" | "Phone" | "On-site";

type Interview = {
  id: string;
  day: number; // 0 = Monday … 4 = Friday
  start: number; // hours, e.g. 9.5 = 09:30
  end: number;
  company: string;
  role: string;
  logo?: string;
  kind: InterviewKind;
  medium: Medium;
};

const STORAGE_KEY = "landeo-marketing-interviews-v1";

// Companies offered in the editor (square icons that read well at small size).
const companyPresets: Array<{ company: string; logo: string }> = [
  { company: "Grindr", logo: "/company-logos/grindr.png" },
  { company: "Revolut", logo: "/company-logos/revolut.png" },
  { company: "Stripe", logo: "/company-logos/stripe.png" },
  { company: "Airbnb", logo: "/company-logos/airbnb.png" },
  { company: "Duolingo", logo: "/company-logos/duolingo.png" },
  { company: "Glovo", logo: "/company-logos/glovo.png" },
  { company: "Typeform", logo: "/company-logos/typeform-icon.png" },
  { company: "Notion", logo: "/company-logos/notion.webp" },
  { company: "Anthropic", logo: "/company-logos/anthropic.webp" },
  { company: "Apple", logo: "/company-logos/apple.svg" },
];
const logoFor = (company: string) => companyPresets.find((p) => p.company === company)?.logo;

const defaultInterviews: Interview[] = ([
  { id: "d1", day: 0, start: 10, end: 10.5, company: "Revolut", role: "Product Analyst", kind: "Intro call", medium: "Phone" },
  { id: "d2", day: 0, start: 16, end: 17, company: "Stripe", role: "Backend Engineer, Payments", kind: "Technical", medium: "Google Meet" },
  { id: "d3", day: 1, start: 11, end: 12, company: "Grindr", role: "Senior Product Designer", kind: "Hiring manager", medium: "Zoom" },
  { id: "d4", day: 2, start: 9.5, end: 10, company: "Typeform", role: "Growth Marketing Manager", kind: "Intro call", medium: "Google Meet" },
  { id: "d5", day: 2, start: 15, end: 16.5, company: "Airbnb", role: "Senior Frontend Engineer", kind: "Final round", medium: "On-site" },
  { id: "d6", day: 3, start: 12, end: 12.75, company: "Duolingo", role: "Product Manager, Learning", kind: "Hiring manager", medium: "Zoom" },
  { id: "d7", day: 4, start: 10, end: 10.5, company: "Glovo", role: "Data Scientist", kind: "Intro call", medium: "Phone" },
  { id: "d8", day: 4, start: 14, end: 15, company: "Notion", role: "Staff Product Designer", kind: "Technical", medium: "Zoom" },
] as Interview[]).map((item) => ({ ...item, logo: logoFor(item.company) }));

const stats = { cvsSent: 248, replies: 37, thisWeekSent: 46 };

const kinds: InterviewKind[] = ["Intro call", "Technical", "Hiring manager", "Final round"];
const media: Medium[] = ["Google Meet", "Zoom", "Phone", "On-site"];
const kindTone: Record<InterviewKind, string> = {
  "Intro call": styles.toneMint,
  Technical: styles.toneSky,
  "Hiring manager": styles.toneSand,
  "Final round": styles.toneLime,
};

const DAY_START = 8;
const DAY_END = 18;
const HOUR_PX = 72;
const hours = Array.from({ length: DAY_END - DAY_START }, (_, i) => DAY_START + i);
const startOptions = Array.from({ length: (DAY_END - DAY_START) * 2 }, (_, i) => DAY_START + i / 2);
const durations = [0.5, 0.75, 1, 1.5];
const weekdayNames = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

function formatTime(value: number) {
  const h = Math.floor(value);
  const min = Math.round((value - h) * 60);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(min).padStart(2, "0")} ${suffix}`;
}

function mondayOf(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

function isInterview(value: unknown): value is Interview {
  const v = value as Interview;
  return Boolean(v) && typeof v.id === "string" && typeof v.company === "string" &&
    Number.isInteger(v.day) && v.day >= 0 && v.day <= 4 &&
    typeof v.start === "number" && typeof v.end === "number" && v.end > v.start &&
    kinds.includes(v.kind) && media.includes(v.medium);
}

function CountUp({ to }: { to: number }) {
  const reduce = useReducedMotion();
  const [value, setValue] = useState(reduce ? to : 0);
  useEffect(() => {
    if (reduce) return setValue(to);
    const controls = animate(0, to, { duration: 1.1, ease: [0.22, 1, 0.36, 1], onUpdate: setValue });
    return () => controls.stop();
  }, [to, reduce]);
  return <>{Math.round(value)}</>;
}

function Logo({ company, src, large = false }: { company: string; src?: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLImageElement>(null);
  // onError can fire before hydration; catch images that already failed.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  const size = large ? styles.logoLarge : "";
  if (src && !failed) return <img ref={ref} className={`${styles.logo} ${size}`} src={src} alt="" onError={() => setFailed(true)} />;
  return <span className={`${styles.logoFallback} ${size}`} aria-hidden="true">{company.slice(0, 1).toUpperCase()}</span>;
}

type Draft = { company: string; customCompany: string; role: string; day: number; start: number; duration: number; kind: InterviewKind; medium: Medium };
const emptyDraft: Draft = { company: "Grindr", customCompany: "", role: "", day: 0, start: 10, duration: 1, kind: "Intro call", medium: "Zoom" };

export function MarketingResultsView() {
  const [weekStart, setWeekStart] = useState<Date>(() => mondayOf(new Date(2026, 11, 7)));
  const [today, setToday] = useState(-1);
  const [interviews, setInterviews] = useState<Interview[]>(defaultInterviews);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState("");
  const roleInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const now = new Date();
    setWeekStart(mondayOf(now));
    const weekday = (now.getDay() + 6) % 7;
    setToday(weekday < 5 ? weekday : -1);
    setEditing(new URLSearchParams(window.location.search).get("edit") === "1");
    try {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
      if (Array.isArray(saved) && saved.every(isInterview)) setInterviews(saved);
    } catch {
      /* ignore corrupt storage */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(interviews));
  }, [interviews, loaded]);

  const days = useMemo(
    () => Array.from({ length: 5 }, (_, i) => {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      return d;
    }),
    [weekStart],
  );
  const sorted = useMemo(() => [...interviews].sort((a, b) => a.day - b.day || a.start - b.start), [interviews]);

  const count = interviews.length;
  const replyRate = Math.round((stats.replies / stats.cvsSent) * 1000) / 10;
  const interviewRate = Math.round((count / stats.replies) * 1000) / 10;
  const rangeLabel = `${days[0].toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${days[4].toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`;
  const funnel = [
    { label: "CVs sent", value: stats.cvsSent, pct: 100 },
    { label: "Emails answered", value: stats.replies, pct: (stats.replies / stats.cvsSent) * 100 },
    { label: "Interviews booked", value: count, pct: (count / stats.cvsSent) * 100 },
  ];

  const addInterview = (event: FormEvent) => {
    event.preventDefault();
    const company = draft.company === "__other" ? draft.customCompany.trim() : draft.company;
    const role = draft.role.trim();
    if (!company || !role) return setError("Add a company and a role.");
    const end = draft.start + draft.duration;
    if (end > DAY_END) return setError(`It must finish by ${formatTime(DAY_END)}.`);
    const clash = interviews.find((i) => i.day === draft.day && draft.start < i.end && end > i.start);
    if (clash) return setError(`It overlaps with ${clash.company} (${formatTime(clash.start)}).`);
    setInterviews((list) => [...list, {
      id: `i${Date.now().toString(36)}`,
      day: draft.day, start: draft.start, end, company, role,
      logo: logoFor(company), kind: draft.kind, medium: draft.medium,
    }]);
    setDraft((d) => ({ ...d, role: "" }));
    setError("");
  };

  const removeInterview = (id: string) => setInterviews((list) => list.filter((i) => i.id !== id));

  // In edit mode, clicking an empty slot pre-fills the form with that day and time.
  const pickSlot = (event: MouseEvent<HTMLDivElement>, day: number) => {
    if (!editing || event.target !== event.currentTarget) return;
    const y = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const start = Math.min(DAY_END - 0.5, Math.max(DAY_START, DAY_START + Math.floor((y / HOUR_PX) * 2) / 2));
    setDraft((d) => ({ ...d, day, start }));
    setError("");
    roleInput.current?.focus();
  };

  return (
    <div className={styles.view} lang="en">
      <header className="view-header">
        <div>
          <span className="overline">SAMPLE DATA · LAST 30 DAYS</span>
          <h1>Your results</h1>
          <p>Landeo applied for you. Here is what came back.</p>
        </div>
      </header>

      <div className={styles.body}>
        <section className={styles.kpis} aria-label="Summary">
          <m.article className={styles.kpi} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.02 }}>
            <span className={styles.kpiLabel}>CVs sent</span>
            <strong className={styles.kpiValue}><CountUp to={stats.cvsSent} /></strong>
            <span className={styles.kpiMeta}>+{stats.thisWeekSent} this week</span>
          </m.article>
          <m.article className={styles.kpi} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }}>
            <span className={styles.kpiLabel}>Emails answered</span>
            <strong className={styles.kpiValue}><CountUp to={stats.replies} /></strong>
            <span className={styles.kpiMeta}>{replyRate}% reply rate</span>
          </m.article>
          <m.article className={`${styles.kpi} ${styles.kpiHero}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.14 }}>
            <span className={styles.kpiLabel}>Interviews booked</span>
            <strong className={styles.kpiValue}><CountUp to={count} /></strong>
            <span className={styles.kpiMeta}>{interviewRate}% of replies · this week</span>
          </m.article>
        </section>

        <section className={styles.funnel} aria-label="Conversion funnel">
          {funnel.map((row, index) => (
            <div className={styles.funnelRow} key={row.label}>
              <span>{row.label}</span>
              <div className={styles.funnelTrack}>
                <m.i
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.max(row.pct, 2.5) / 100 }}
                  transition={{ delay: 0.2 + index * 0.1, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                />
              </div>
              <b>{row.value}</b>
            </div>
          ))}
        </section>

        {editing && (
          <form className={styles.editor} onSubmit={addInterview} aria-label="Add an interview">
            <div className={styles.editorHead}>
              <strong>Edit interviews</strong>
              <span>Only shown with <code>?edit=1</code>. Open the page without it to record. Tip: click an empty slot to pick its day and time.</span>
            </div>
            <div className={styles.editorFields}>
              <label>Company
                <select value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })}>
                  {companyPresets.map((p) => <option key={p.company}>{p.company}</option>)}
                  <option value="__other">Other…</option>
                </select>
              </label>
              {draft.company === "__other" && (
                <label>Name
                  <input value={draft.customCompany} onChange={(e) => setDraft({ ...draft, customCompany: e.target.value })} placeholder="Company" />
                </label>
              )}
              <label className={styles.editorWide}>Role
                <input ref={roleInput} value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} placeholder="e.g. Product Designer" />
              </label>
              <label>Day
                <select value={draft.day} onChange={(e) => setDraft({ ...draft, day: Number(e.target.value) })}>
                  {weekdayNames.map((name, i) => <option key={name} value={i}>{name}</option>)}
                </select>
              </label>
              <label>Start
                <select value={draft.start} onChange={(e) => setDraft({ ...draft, start: Number(e.target.value) })}>
                  {startOptions.map((t) => <option key={t} value={t}>{formatTime(t)}</option>)}
                </select>
              </label>
              <label>Length
                <select value={draft.duration} onChange={(e) => setDraft({ ...draft, duration: Number(e.target.value) })}>
                  {durations.map((d) => <option key={d} value={d}>{d * 60} min</option>)}
                </select>
              </label>
              <label>Type
                <select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as InterviewKind })}>
                  {kinds.map((k) => <option key={k}>{k}</option>)}
                </select>
              </label>
              <label>Where
                <select value={draft.medium} onChange={(e) => setDraft({ ...draft, medium: e.target.value as Medium })}>
                  {media.map((k) => <option key={k}>{k}</option>)}
                </select>
              </label>
            </div>
            <div className={styles.editorActions}>
              <button type="submit" className="button button-primary">Add interview</button>
              <button type="button" className="button button-ghost" onClick={() => { setInterviews(defaultInterviews); setError(""); }}>Reset to sample week</button>
              <button type="button" className="button button-ghost" onClick={() => setInterviews([])}>Clear all</button>
              {error && <span className={styles.editorError} role="alert">{error}</span>}
            </div>
          </form>
        )}

        <div className={styles.calendarLayout}>
          <section className={styles.calendarCard} aria-labelledby="results-calendar-title">
            <div className={styles.calendarHead}>
              <div>
                <h2 id="results-calendar-title">Interview calendar</h2>
                <p>{rangeLabel} · {count} interviews</p>
              </div>
              <ul className={styles.legend} aria-label="Interview types">
                {kinds.map((kind) => <li key={kind}><i className={kindTone[kind]} />{kind}</li>)}
              </ul>
            </div>

            <div className={styles.calendarScroll}>
              <div className={styles.calendar} style={{ ["--hour" as string]: `${HOUR_PX}px` }}>
                <div className={styles.corner} />
                {days.map((d, i) => (
                  <div key={i} className={`${styles.dayHead} ${i === today ? styles.isToday : ""}`}>
                    <span>{d.toLocaleDateString("en-US", { weekday: "short" })}</span>
                    <b>{d.getDate()}</b>
                  </div>
                ))}
                <div className={styles.hoursCol} aria-hidden="true">
                  {hours.map((h) => (
                    <span key={h} style={{ top: (h - DAY_START) * HOUR_PX }}>
                      {h === 12 ? "12 PM" : h > 12 ? `${h - 12} PM` : `${h} AM`}
                    </span>
                  ))}
                </div>
                {days.map((d, dayIndex) => (
                  // Click-a-slot is a mouse shortcut; the editor form is the keyboard path.
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
                  <div
                    key={dayIndex}
                    className={`${styles.dayCol} ${dayIndex === today ? styles.isToday : ""} ${editing ? styles.dayColEditable : ""}`}
                    style={{ height: (DAY_END - DAY_START) * HOUR_PX }}
                    onClick={(event) => pickSlot(event, dayIndex)}
                  >
                    <AnimatePresence>
                      {interviews.filter((item) => item.day === dayIndex).map((item) => {
                        const duration = item.end - item.start;
                        const short = duration <= 0.5;
                        const compact = duration < 1.25;
                        return (
                          <m.article
                            key={item.id}
                            className={`${styles.event} ${kindTone[item.kind]} ${short ? styles.eventShort : ""}`}
                            style={{ top: (item.start - DAY_START) * HOUR_PX + 2, height: duration * HOUR_PX - 4 }}
                            initial={{ opacity: 0, scale: 0.96 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.94 }}
                            transition={{ duration: 0.2 }}
                            aria-label={`${item.kind} with ${item.company}, ${weekdayNames[dayIndex]} ${formatTime(item.start)} to ${formatTime(item.end)}`}
                          >
                            <div className={styles.eventTop}>
                              <Logo company={item.company} src={item.logo} />
                              <strong>{item.company}</strong>
                            </div>
                            <time>{formatTime(item.start)}{short ? "" : ` – ${formatTime(item.end)}`}</time>
                            {!short && <span className={styles.eventRole}>{item.role}</span>}
                            {!compact && <span className={styles.eventKind}>{item.kind} · {item.medium}</span>}
                            {editing && (
                              <button type="button" className={styles.remove} onClick={() => removeInterview(item.id)} aria-label={`Remove ${item.company} interview`}>×</button>
                            )}
                          </m.article>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <aside className={styles.upcoming} aria-labelledby="results-upcoming-title">
            <h2 id="results-upcoming-title">This week</h2>
            {sorted.length === 0 ? (
              <p className={styles.note}>No interviews yet.</p>
            ) : (
              <ol>
                {sorted.map((item) => (
                  <li key={item.id}>
                    <Logo company={item.company} src={item.logo} />
                    <div>
                      <strong>{item.company}</strong>
                      <span>{item.role}</span>
                      <small>{days[item.day].toLocaleDateString("en-US", { weekday: "short" })} · {formatTime(item.start)} · {item.kind}</small>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            <p className={styles.note}>Interviews are added automatically when a recruiter replies with a time.</p>
          </aside>
        </div>
      </div>
    </div>
  );
}
