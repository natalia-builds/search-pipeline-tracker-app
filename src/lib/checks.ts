// The checks shown beside the resume and headline. Every rule comes from the person's own settings,
// so the app has nothing personal built in.
import { plain } from "./markdown";
import { isActive, type Application, type Settings } from "./types";

export type Level = "ok" | "warn" | "fail";
export interface Check {
  level: Level;
  text: string;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const WORD = "[\\p{L}\\p{N}_]";
/** A word or phrase as a pattern that doesn't match inside a longer word. A symbol at either end, as in ".NET" or "C++", needs no gap beside it. Use it with the "u" flag. */
const wholeWord = (s: string) => {
  const edge = (at: string) => new RegExp(at, "u").test(s);
  return `${edge(`^${WORD}`) ? `(?<!${WORD})` : ""}${escapeRegex(s)}${edge(`${WORD}$`) ? `(?!${WORD})` : ""}`;
};
const DASHES = /[—–]/g;

/** One check for each word found that has advice, then one for the rest together. */
function toneChecks(text: string, s: Settings, verb: "replace" | "reconsider"): Check[] {
  const list = s.toneWords.map((w) => w.trim()).filter(Boolean);
  if (!list.length) return [];
  // Longest first, so "responsible for" is found before "responsible".
  const re = new RegExp(list.sort((a, b) => b.length - a.length).map(wholeWord).join("|"), "giu");
  const found = [...new Set((text.match(re) || []).map((w) => w.toLowerCase()))];
  if (!found.length) return [{ level: "ok", text: "None of your words to avoid." }];
  const advice = new Map(s.toneAdvice.map((a) => [a.word.trim().toLowerCase(), a.advice]));
  const out: Check[] = found
    .filter((w) => advice.has(w))
    .map((w) => ({ level: "warn", text: `${verb === "replace" ? "Replace" : "Reconsider"} "${w}": ${advice.get(w)!.replace(/([^.!?])$/, "$1.")}` }));
  const rest = found.filter((w) => !advice.has(w));
  if (rest.length) out.push({ level: "warn", text: `Words to ${verb}: ${rest.join(", ")}.` });
  return out;
}

const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?";
// "Jan 2021", "01/2021", "2021", "01/21" (the month has to be 1 to 12), or a word for now.
const DATE = `(?:(?:${MONTH}\\s+|\\d{1,2}/)?(?:19|20)\\d{2}|(?:0?[1-9]|1[0-2])/\\d{2}|Present|Current|Now|Today)`;
const RANGE = `${DATE}\\s*(?:-|–|—|to)\\s*${DATE}\\s*$`;
const SPACED = new RegExp(`\\S(\\s+)${RANGE}`, "i");
// No space at all, as when a Tab is deleted or lost in a paste: "Manager04/18 - 09/22".
const TOUCHING = new RegExp(`[\\p{L})\\]](?=\\d)${RANGE}`, "iu");
// The same before a month name. The capital letter tells "ManagerMay 2021" from "Summary 2021".
const TOUCHING_MONTH = /(?:\p{Ll}{3}|[)\]])(?=(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(?:19|20)\d{2}\s*(?:-|–|—|to)\s)/u;

/** Where a date range at the end of a line starts, and where the text before it ends. Null if there is none, or nothing before it. */
export function datesAtEnd(line: string): { textEnd: number; datesStart: number } | null {
  const month = TOUCHING_MONTH.exec(line);
  if (month) {
    const at = month.index + month[0].length;
    if (new RegExp(`^${RANGE}`, "i").test(line.slice(at))) return { textEnd: at, datesStart: at };
  }
  const spaced = SPACED.exec(line);
  if (spaced) return { textEnd: spaced.index + 1, datesStart: spaced.index + 1 + spaced[1].length };
  const touching = TOUCHING.exec(line);
  return touching ? { textEnd: touching.index + 1, datesStart: touching.index + 1 } : null;
}

/**
 * Lines that end in a date range with no Tab before it. Dates only move to the right of a heading
 * when a real Tab separates them, and text pasted from a PDF or Word often has spaces or nothing instead.
 * Works on the Markdown, because `plain` turns Tabs into " | ". Bullets, the name and section
 * headings (# and ##) are left out.
 */
export function untabbedDateLines(md: string): string[] {
  const out: string[] = [];
  for (const line of md.replace(/\r/g, "").split("\n")) {
    if (!line.trim() || line.includes("\t") || /^\s*[*-]\s/.test(line) || /^\s*#{1,2}\s/.test(line)) continue;
    if (datesAtEnd(line)) out.push(line.replace(/^\s*#+\s+/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim());
  }
  return out;
}

function tabCheck(md: string): Check {
  const lines = untabbedDateLines(md);
  if (!lines.length) return { level: "ok", text: "Dates have a Tab before them." };
  const first = lines[0].length > 60 ? `${lines[0].slice(0, 60)}…` : lines[0];
  const more = lines.length - 1;
  const rest = more ? ` ${more} more ${more === 1 ? "line" : "lines"} like this.` : "";
  return {
    level: "warn",
    text: `"${first}" has no Tab before its dates. Put one there so they line up on the right, or choose Tidy pasted text.${rest}`,
  };
}

export interface JobBullets {
  /** The title, and the company when it has a line of its own above. */
  name: string;
  bullets: number;
}

/** Section headings that hold jobs. If none of them does, as in another language, every section is read. */
const WORK_SECTION = /\b(?:experience|employment|work|career|history)\b/i;

/**
 * The jobs on a resume that have bullets, in order, with how many each has. A ### line starts a job, and
 * so does a line with a Tab or dates in it. When a ### line has no bullets of its own, it is the
 * company for the titles under it, so two titles at one company are two jobs.
 */
export function jobBullets(md: string): JobBullets[] {
  const jobs: (JobBullets & { work: boolean })[] = [];
  let work = false;
  let company = "";
  let job: (JobBullets & { work: boolean }) | null = null;
  for (const line of md.replace(/\r/g, "").split("\n")) {
    if (/^\s*[*-]\s+\S/.test(line)) {
      if (!job) continue;
      if (!job.bullets) jobs.push(job);
      job.bullets++;
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading && heading[1].length <= 2) {
      work = WORK_SECTION.test(heading[2]);
      company = "";
      job = null;
      continue;
    }
    const dates = datesAtEnd(line);
    if (!heading && !dates && !line.includes("\t")) continue;
    const title = plain((dates ? line.slice(0, dates.textEnd) : line).split("\t")[0]).replace(/[\s|,(-]+$/, "");
    if (heading?.[1] === "###") company = "";
    job = { name: company && company !== title ? `${title}, ${company}` : title, bullets: 0, work };
    if (heading?.[1] === "###") company = title;
  }
  const atWork = jobs.filter((j) => j.work);
  return (atWork.length ? atWork : jobs).map(({ name, bullets }) => ({ name, bullets }));
}

function bulletCheck(md: string, s: Settings): Check | null {
  if (!s.maxBulletsNewest && !s.maxBulletsEarlier) return null;
  const jobs = jobBullets(md);
  if (!jobs.length) return { level: "warn", text: "No jobs with bullets found, so your bullet limits weren't checked. Start each job with ### or put a Tab between its title and dates." };
  const limitFor = (i: number) => (i ? s.maxBulletsEarlier : s.maxBulletsNewest);
  const over = jobs.flatMap((j, i) => (limitFor(i) && j.bullets > limitFor(i) ? [{ ...j, i }] : []));
  if (!over.length) return { level: "ok", text: "Bullets under each job are within your limits." };
  const [{ name, bullets, i }] = over;
  const more = over.length - 1;
  const rest = more ? ` ${more} more ${more === 1 ? "job is" : "jobs are"} over your limit.` : "";
  return { level: "warn", text: `${name} has ${bullets} bullets. Your limit for ${i ? "earlier jobs" : "your newest job"} is ${limitFor(i)}.${rest}` };
}

export function resumeChecks(md: string, s: Settings): Check[] {
  const res: Check[] = [];
  const txt = plain(md);

  res.push(tabCheck(md));

  if (s.flagDashes) {
    const n = (md.match(DASHES) || []).length;
    res.push(n ? { level: "fail", text: `${n} em or en dash${n > 1 ? "es" : ""} found. Replace with a hyphen.` } : { level: "ok", text: "No em or en dashes." });
  }

  for (const phrase of s.mustInclude.map((p) => p.trim()).filter(Boolean)) {
    const has = new RegExp(wholeWord(phrase), "iu").test(txt);
    res.push(has ? { level: "ok", text: `Includes "${phrase}".` } : { level: "fail", text: `"${phrase}" is missing from this version.` });
  }

  res.push(...toneChecks(txt, s, "replace"));

  const claims = s.experienceClaims.filter((c) => c.area.trim() && c.years > 0);
  if (claims.length) {
    const bad: string[] = [];
    // Longest areas first, so "product leadership" is matched before "product".
    const areas = claims.map((c) => c.area.trim()).sort((a, b) => b.length - a.length);
    const re = new RegExp(`(\\d+)\\+?\\s*(?:years?\\s+)?(?:of\\s+)?(?:experience\\s+)?in\\s+(${areas.map(wholeWord).join("|")})`, "giu");
    for (const m of txt.matchAll(re)) {
      const claim = claims.find((c) => c.area.trim().toLowerCase() === m[2].toLowerCase());
      if (claim && Number(m[1]) !== claim.years) bad.push(`${m[1]} in ${m[2]} (yours: ${claim.years})`);
    }
    res.push(bad.length ? { level: "fail", text: `Experience years don't match your settings: ${bad.join("; ")}.` } : { level: "ok", text: "Experience years match your settings." });
  }

  if (s.teamSizes.length) {
    const odd = [...txt.matchAll(/(\d+)\s+direct reports/gi)].map((m) => Number(m[1])).filter((n) => !s.teamSizes.includes(n));
    res.push(
      odd.length
        ? { level: "warn", text: `Team size ${odd.join(", ")} isn't one of yours (${s.teamSizes.join(", ")}).` }
        : { level: "ok", text: "Team sizes match your settings." },
    );
  }

  const bullets = bulletCheck(md, s);
  if (bullets) res.push(bullets);
  return res;
}

export const HEADLINE_MAX = 220;

export function headlineChecks(text: string, s: Settings, currentResume: { label: string; content: string } | null): Check[] {
  const out: Check[] = [];
  const len = [...text].length;
  out.push(
    len > HEADLINE_MAX
      ? { level: "fail", text: `${len} characters, ${len - HEADLINE_MAX} over LinkedIn's ${HEADLINE_MAX} limit.` }
      : { level: "ok", text: `${len} of ${HEADLINE_MAX} characters.` },
  );
  if (s.flagDashes) {
    out.push(DASHES.test(text) ? { level: "fail", text: "Em or en dash found. Use a hyphen or a pipe." } : { level: "ok", text: "No em or en dashes." });
    DASHES.lastIndex = 0;
  }
  if (currentResume) {
    const resume = plain(currentResume.content).replace(/\s+/g, " ");
    const figures = [...new Set(text.match(/(?<![A-Za-z0-9])\$?\d[\d.,]*[%xXKMB]*\+?(?![A-Za-z0-9])/g) || [])]
      .map((f) => f.trim())
      .filter((f) => /\d/.test(f) && !/^\d{1,2}$/.test(f));
    const missing = figures.filter((f) => !resume.includes(f));
    if (figures.length)
      out.push(
        missing.length
          ? { level: "warn", text: `Not on your current resume (${currentResume.label}) as written: ${missing.join(", ")}. Check they match.` }
          : { level: "ok", text: `Figures match your current resume (${figures.join(", ")}).` },
      );
  }
  out.push(...toneChecks(text, s, "reconsider").filter((c) => c.level === "warn"));
  return out;
}

/** Reads the highest number from a pay range such as "$180K - $210K" or "150,000-175,000". */
export function topOfRange(txt: string): number | null {
  if (!txt) return null;
  const nums = [...String(txt).replace(/,/g, "").matchAll(/\$?\s*(\d+(?:\.\d+)?)\s*([kK])?/g)]
    .map((m) => {
      let n = parseFloat(m[1]);
      if (m[2] || n < 1000) n *= 1000;
      return n;
    })
    .filter((n) => n >= 20000);
  return nums.length ? Math.max(...nums) : null;
}

export function applicationFlags(a: Application, s: Settings, today: string): string[] {
  const flags: string[] = [];
  const top = topOfRange(a.base);
  if (!a.base) flags.push("No pay range listed - ask early");
  else if (s.payFloor > 0 && top && top < s.payFloor) flags.push(`Pay tops out under $${Math.round(s.payFloor / 1000)}K`);
  if (a.bonus === "Not mentioned") flags.push("No bonus mentioned - ask about structure");
  if (a.setup && s.flaggedSetups.includes(a.setup)) flags.push(a.setup);
  if (a.nextDate && a.nextDate < today && (isActive(a.status) && a.status !== "Offer")) flags.push("Next step overdue");
  return flags;
}
