// The interactive page. It keeps the person's library in memory, saves it through the local server
// (into a file on their own computer) after every change, and redraws the current section.
import { formatAvoidWords, readAvoidWords } from "../lib/avoidWords";
import { applicationFlags, HEADLINE_MAX, headlineChecks, resumeChecks, type Check } from "../lib/checks";
import { lineDiff, wordDiff } from "../lib/diff";
import { boldedMetrics, bulletCount, esc, plain, renderMarkdown, wordCount } from "../lib/markdown";
import { SAMPLES } from "../lib/sample";
import type { PdfPages } from "../lib/pdf";
import { AI_INSTRUCTIONS, FORMAT_EXAMPLE } from "../lib/formatHelp";
import { APP_VERSION, hasNews, releaseOf, releasesUpTo } from "../lib/news";
import { setupStatus, type SetupLevel, type SetupSection } from "../lib/setup";
import { tidyPasted } from "../lib/tidy";
import { openServerStore } from "../lib/serverStore";
import { isStalePageError, STALE_PAGE_MESSAGE } from "../lib/stale";
import { draftAtRisk, headlineDraftAtRisk, headlineSaveBlocker, normalizeHeadline, resumeSaveBlocker, type SaveBlocker } from "../lib/saveRules";
import { isNameTaken, nextVersionName } from "../lib/versionNames";
import { backupFilename, exportBackup, loadLibrary, parseBackup, saveLibrary, STORAGE_KEY, type KeyValueStore } from "../lib/storage";
import { BONUS_OPTIONS, emptyLibrary, isActive, MAX_PAGE_LIMIT, STATUSES, type Application, type Contact, type Library, type Settings } from "../lib/types";

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector<T>(s);
const BASE = import.meta.env.BASE_URL.endsWith("/") ? import.meta.env.BASE_URL : import.meta.env.BASE_URL + "/";

/* ---------- small browser helpers ---------- */
function browserStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    s.getItem(STORAGE_KEY);
    return s;
  } catch {
    return null;
  }
}
// Per-device conveniences (open section, unsaved drafts, hidden set-up reminders) stay in the
// browser's storage, which belongs to one address, port included. A draft is work the person would
// miss, so the desktop window keeps the same port (see desktop/port.mjs).
// The library itself is saved by the local server, not here.
const prefStore = browserStore();
const pref = {
  get: (k: string) => {
    try {
      return prefStore?.getItem("spt." + k) ?? null;
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      prefStore?.setItem("spt." + k, v);
    } catch {}
  },
  del: (k: string) => {
    try {
      (prefStore as Storage | null)?.removeItem("spt." + k);
    } catch {}
  },
};
// Save results arrive in the background, after the screen has drawn. The handlers are filled in below.
const saveEvents = { error: (_m: string) => {}, saved: () => {} };
const opened = await openServerStore({ onSaveError: (m) => saveEvents.error(m), onSaved: () => saveEvents.saved() });
const store = opened.store;
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const fmtDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};
const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso + "T12:00:00").getTime()) / 86400000);

/* ---------- state ---------- */
type Section = "resume" | "apps" | "contacts" | "headline" | "settings";
type ResumeTab = "preview" | "edit" | "history" | "compare";
const SECTIONS: Section[] = ["resume", "apps", "contacts", "headline", "settings"];
const loaded = loadLibrary(store);
let lib: Library = loaded.library;
const hashSection = location.hash.replace("#", "") as Section;
const S = {
  section: (SECTIONS.includes(hashSection) ? hashSection : (pref.get("section") as Section)) || "resume",
  tab: ((pref.get("tab") as ResumeTab) || "preview") as ResumeTab,
  view: null as string | null,
  tidyUndo: null as string | null,
  discarded: null as string | null,
  askEdit: null as string | null,
  askEditH: null as string | null,
  cmpA: null as string | null,
  cmpB: null as string | null,
  filter: pref.get("filter") || "Active",
  editing: null as string | null,
  confirmDel: null as string | null,
  editingC: null as string | null,
  confirmDelC: null as string | null,
  shareFor: null as string | null,
  cFilter: "",
  hlEditing: false,
  /** Whether the Edit tab shows the formatting help, in the draft preview's place. Null until the tab is
      drawn, which then opens it only if the editor is empty. Leaving the tab sets it back to null. */
  helpOpen: null as boolean | null,
  /** Whether the Edit tab shows the draft preview. It is shown until the person hides it. */
  draftPreview: pref.get("draftPreview") !== "hidden",
  setupReminders: pref.get("setupReminders") !== "hidden",
  /** Whether to say, once, that the app was updated. Worked out below, when the page opens. */
  news: false,
  hlCmpA: null as string | null,
  hlCmpB: null as string | null,
  delV: null as string | null,
  delH: null as string | null,
  confirmWipe: false,
  pendingRestore: null as Library | null,
  settingsErrors: [] as { id: string; msg: string }[],
  /** What was typed in the settings form, kept while there are errors so nothing is lost. */
  settingsDraft: null as Record<string, string> | null,
  loadError: loaded.error,
  saveError: null as string | null,
  /** Why the local server couldn't be reached, if it couldn't. */
  serverError: opened.error,
  /** Set when a part of the app failed to load because the app was updated after this page opened. */
  outOfDate: false,
};
if (!SECTIONS.includes(S.section)) S.section = "resume";
// If saved data couldn't be read, keep a copy under another key before anything can overwrite it.
if (loaded.error && loaded.raw) {
  try {
    store?.setItem(STORAGE_KEY + ".unreadable", loaded.raw);
  } catch {}
}

/** Applies a change, saves it, and redraws. */
function commit(change: (l: Library) => void, message?: string) {
  const next: Library = structuredClone(lib);
  change(next);
  const err = saveLibrary(store, next);
  if (err) {
    S.saveError = err;
    announce(err + " Download a backup so you don't lose your work.", "error");
    render();
    return false;
  }
  lib = next;
  render();
  if (message) announce(message);
  return true;
}
// The server saves in the background. If that fails, say so; when a later save works, clear the warning.
saveEvents.error = (m) => {
  S.saveError = m;
  announce(m, "error");
  render();
};
saveEvents.saved = () => {
  S.saveError = null;
  announce("Saved again.");
  render();
};
// Leaving the page while a change is still on its way to the disk would lose it.
window.addEventListener("beforeunload", (e) => {
  if (opened.store?.hasUnsaved()) e.preventDefault();
});

/* ---------- lookups ---------- */
const versions = () => lib.versions.slice().sort((a, b) => a.n - b.n);
const vById = (id: string | null) => lib.versions.find((v) => v.id === id) || null;
const current = () => vById(lib.currentVersion) || versions().slice(-1)[0] || null;
const appsFor = (vid: string) => lib.applications.filter((a) => a.versionId === vid);
const sharedWith = (vid: string) => lib.contacts.filter((c) => c.shares.some((s) => s.versionId === vid));
const lastShare = (c: Contact) => c.shares.slice().sort((a, b) => b.date.localeCompare(a.date))[0] || null;
const hlSorted = () => lib.headlines.slice().sort((a, b) => a.n - b.n);
const hlById = (id: string | null) => lib.headlines.find((h) => h.id === id) || null;
const shownVersion = () => vById(S.view) || current();
const curHeadline = () => hlById(lib.currentHeadline) || hlSorted().slice(-1)[0] || null;
const hasData = () => !!(lib.versions.length || lib.applications.length || lib.contacts.length || lib.headlines.length);
// Without browser storage there is nowhere to remember that the note was seen, so it isn't shown.
S.news = !!prefStore && hasNews(pref.get("seenVersion"), APP_VERSION, hasData());
if (!S.news && store && !S.loadError) pref.set("seenVersion", APP_VERSION);
const DRAFT = "draft.resume";
const HL_DRAFT = "draft.headline";

/* ---------- announcements ---------- */
// Two live regions, both in the page from the start. Successes and progress go to #status (polite:
// read when the screen reader is idle). Problems go to #alert (role="alert": read at once) with a
// leading "Problem:" so the meaning does not depend on color. "alert-only" is for a problem that is
// already shown next to its field: screen readers hear it, but the line is hidden so it isn't shown twice.
type AnnounceKind = "status" | "error" | "alert-only";
let announceTimer: number | undefined;
function announce(msg: string, kind: AnnounceKind = "status") {
  const status = $("#status");
  const alert = $("#alert");
  if (!status || !alert) return;
  const isProblem = kind !== "status";
  const el = isProblem ? alert : status;
  // Only one message shows at a time.
  status.textContent = "";
  alert.textContent = "";
  alert.classList.toggle("sr-only", kind === "alert-only");
  // A short pause makes screen readers read the same message again if it repeats.
  window.setTimeout(() => (el.textContent = isProblem ? "Problem: " + msg : msg), 30);
  window.clearTimeout(announceTimer);
  announceTimer = window.setTimeout(() => {
    status.textContent = "";
    alert.textContent = "";
  }, isProblem ? 15000 : 8000);
}

/* ---------- version names ---------- */
// Refuses a version name that is already used: shows the error under the box, links it to the
// box, moves focus there and announces it. Returns true when the save must stop.
function rejectDuplicateName(input: HTMLInputElement, name: string, existingNames: string[]): boolean {
  if (!isNameTaken(existingNames, name)) return false;
  const message = `${name.trim()} is already used by another version. Choose a different name.`;
  const error = document.getElementById(input.id + "-err");
  if (error) error.textContent = message;
  input.setAttribute("aria-invalid", "true");
  input.focus();
  input.select();
  // Focusing brings the box into view; make sure its message, just below, is in view as well.
  error?.scrollIntoView({ block: "nearest" });
  // The box already shows the message in red, so the alert region only tells screen readers.
  announce(message, "alert-only");
  return true;
}

// Clears that error as soon as the person changes the name.
function clearNameError(input: HTMLInputElement) {
  input.removeAttribute("aria-invalid");
  const error = document.getElementById(input.id + "-err");
  if (error) error.textContent = "";
}

/* ---------- when "Save version" is available ---------- */
// The button is turned off with aria-disabled, not the disabled attribute, so it can still be
// reached with the Tab key and read out as unavailable. A line beside it says why.
function resumeSaveReason(blocker: SaveBlocker, cur: { label: string } | null): string {
  if (blocker === "empty") return "Paste your resume to save a version.";
  if (blocker === "unchanged") return `No changes since ${cur ? cur.label : "the current version"}. Change the text to save a new version.`;
  return "";
}
/** The line under "Save version": why it is off, or else that the draft isn't saved. */
function resumeSaveHint(text: string, cur: { label: string; content: string } | null): string {
  const reason = resumeSaveReason(resumeSaveBlocker(text, cur ? cur.content : null), cur);
  return reason || (cur ? `Unsaved draft based on ${cur.label}. It stays on this computer until you save or discard it.` : "");
}
/** "Discard draft" while the text differs from the current version, or a way back just after discarding. */
function discardButton(text: string, cur: { content: string } | null): string {
  if (cur && text !== cur.content) return '<button class="btn" data-act="discard">Discard draft</button>';
  return S.discarded != null ? '<button class="btn" data-act="undiscard">Undo discard</button>' : "";
}
function headlineSaveReason(blocker: SaveBlocker, cur: { label: string } | null): string {
  if (blocker === "empty") return "Add your headline to save a version.";
  if (blocker === "unchanged") return `Same as ${cur ? cur.label : "the current headline"}. Change the text to save a new version.`;
  return "";
}
function setSaveButton(buttonSelector: string, hintId: string, reason: string) {
  const button = $(buttonSelector);
  if (button) {
    if (reason) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  }
  const hint = document.getElementById(hintId);
  if (hint) hint.textContent = reason;
}
function updateResumeSave(text: string) {
  const cur = current();
  setSaveButton('[data-act="savev"]', "vSaveHint", resumeSaveReason(resumeSaveBlocker(text, cur ? cur.content : null), cur));
  const hint = document.getElementById("vSaveHint");
  if (hint) hint.textContent = resumeSaveHint(text, cur);
  const slot = document.getElementById("discardSlot");
  if (slot) slot.innerHTML = discardButton(text, cur);
}
function updateHeadlineSave(rawText: string) {
  const cur = curHeadline();
  setSaveButton('[data-act="hlsave"]', "hlSaveHint", headlineSaveReason(headlineSaveBlocker(rawText, cur ? cur.text : null), cur));
}

/* ---------- shared pieces ---------- */
/** The last page layout worked out, and the text and page limit it was for. */
let laidOut: { md: string; limit: number; pages: PdfPages | null } | null = null;
const pagesFor = (md: string) => (laidOut && laidOut.md === md && laidOut.limit === lib.settings.pageLimit ? laidOut : null);
function pageCountText(md: string): string {
  const known = pagesFor(md);
  if (!known) return "Working out the page count...";
  if (!known.pages) return "The page count couldn't be worked out.";
  const { pages: n, fit } = known.pages;
  if (!fit) return `Too long for ${pages(lib.settings.pageLimit)} at a readable size, so the PDF is ${pages(n)}. Trim a bullet or two, or raise the page limit.`;
  return `The PDF is ${pages(n)}.`;
}
/** Where the page count and breaks show now, and the text they are for: the Preview tab's version, or the draft beside the editor. */
function pagesShown() {
  if (S.section !== "resume") return null;
  const md = S.tab === "preview" ? shownVersion()?.content : S.tab === "edit" && previewOn() ? $<HTMLTextAreaElement>("#ed")?.value : undefined;
  return md === undefined ? null : { tab: S.tab, md };
}
/** Works out the pages for the text being shown, then fills in the count and breaks without redrawing the rest. */
async function updatePages() {
  const shown = pagesShown();
  if (!shown) return;
  const { tab, md } = shown;
  if (md.trim() && !pagesFor(md)) {
    const limit = lib.settings.pageLimit;
    let result: PdfPages | null = null;
    try {
      const { resumePages } = await import("../lib/pdf");
      result = await resumePages(md, limit, BASE);
    } catch {}
    // The person may have moved on, typed more, or changed the limit, while this was being worked out.
    const now = pagesShown();
    if (now?.tab !== tab || now.md !== md || lib.settings.pageLimit !== limit) return;
    laidOut = { md, limit, pages: result };
  }
  if (tab === "edit") return drawDraft(md);
  $("#pageCount")!.textContent = pageCountText(md);
  $("#previewSheet")!.innerHTML = renderMarkdown(md, pagesFor(md)?.pages?.starts);
}

const LEVEL_WORD = { ok: "Passed", warn: "Check", fail: "Problem" };
const checksCard = (list: Check[], title = "Checks") =>
  `<section class="card" aria-label="${esc(title)}"><h3 class="card-h">${esc(title)}</h3>${
    list.length
      ? list.map((x) => `<div class="check"><span class="dot ${x.level}" aria-hidden="true"></span><span><span class="sr-only">${LEVEL_WORD[x.level]}: </span>${esc(x.text)}</span></div>`).join("")
      : `<p class="hint">No checks set up yet. Add your own in <button class="link" data-section="settings">Settings</button>.</p>`
  }</section>`;

function sideHtml(md: string) {
  const mx = boldedMetrics(md);
  return `<div class="side">
    ${checksCard(resumeChecks(md, lib.settings))}
    <section class="card" aria-label="Size"><h3 class="card-h">Size</h3><div class="stats">
      <div><b>${wordCount(md)}</b><span>words</span></div>
      <div><b>${plain(md).length.toLocaleString()}</b><span>characters</span></div>
      <div><b>${bulletCount(md)}</b><span>bullets</span></div></div></section>
    <section class="card" aria-label="Bolded numbers"><h3 class="card-h">Bolded numbers (${mx.length})</h3><div class="chips">${
      mx.map((m) => `<span class="chip">${esc(m)}</span>`).join("") || '<span class="hint">None bolded.</span>'
    }</div></section>
  </div>`;
}

// One panel sits beside the editor: the formatting help if it is open, otherwise the draft preview unless hidden.
const previewOn = () => S.draftPreview && !S.helpOpen;
const panelButton = (act: string, on: boolean, name: string) => `<button class="btn small" data-act="${act}">${on ? "Hide" : "Show"} ${name}</button>`;
/** Shows the right panel in place: render() would clear the version name, the note, the cursor and undo. */
function updatePanel() {
  const col = $("#panelCol")!;
  col.hidden = !S.helpOpen && !S.draftPreview;
  col.closest(".cols")!.classList.toggle("previewing", !col.hidden);
  $("#formatHelp")!.hidden = !S.helpOpen;
  $("#draftPreview")!.hidden = !previewOn();
  if (previewOn()) {
    drawDraft($<HTMLTextAreaElement>("#ed")!.value);
    void updatePages();
  }
  $('[data-act="formathelp"]')!.textContent = `${S.helpOpen ? "Hide" : "Show"} formatting help`;
  $('[data-act="draftpreview"]')!.textContent = `${previewOn() ? "Hide" : "Show"} draft preview`;
}

function draftSheetHtml(md: string) {
  return md.trim() ? renderMarkdown(md, pagesFor(md)?.pages?.starts) : '<p class="hint">Your resume will appear here as you type.</p>';
}
const draftCountText = (md: string) => (md.trim() ? pageCountText(md) : "");
function drawDraft(md: string) {
  $("#draftPageCount")!.textContent = draftCountText(md);
  $("#draftSheet")!.innerHTML = draftSheetHtml(md);
}

function sentTo(vid: string) {
  const list = appsFor(vid);
  const cs = sharedWith(vid);
  const parts: string[] = [];
  if (list.length) parts.push(`<span class="hint">Applications: ${list.map((a) => `<button class="link" data-act="openapp" data-id="${esc(a.id)}">${esc(a.company)}</button>`).join(", ")}</span>`);
  if (cs.length) parts.push(`<span class="hint">Shared with: ${cs.map((c) => `<button class="link" data-act="opencontact" data-id="${esc(c.id)}">${esc(c.name)}</button>`).join(", ")}</span>`);
  return parts.length ? `<div class="sent-to">${parts.join("")}</div>` : "";
}

const versionOption = (v: { id: string; label: string; createdAt: string; note: string }, selected: boolean) =>
  `<option value="${esc(v.id)}"${selected ? " selected" : ""}>${esc(v.label)} - ${fmtDate(v.createdAt)}${v.note ? " - " + esc(v.note.slice(0, 36)) : ""}</option>`;

const pages = (n: number) => `${n} page${n === 1 ? "" : "s"}`;
function pageLimitOptions() {
  const cur = lib.settings.pageLimit;
  const opts = [`<option value="0"${cur === 0 ? " selected" : ""}>No limit</option>`];
  for (let n = 1; n <= MAX_PAGE_LIMIT; n++) opts.push(`<option value="${n}"${cur === n ? " selected" : ""}>${pages(n)}</option>`);
  return opts.join("");
}

/* ---------- set-up reminders ---------- */
const LEVEL_TEXT: Record<SetupLevel, string> = { "not started": "Not started", "needs attention": "Needs attention", done: "Done" };
// The shapes differ as well as the colors, and the words are always there too.
const setupMark = (level: SetupLevel) => `<span class="mark ${{ "not started": "todo", "needs attention": "look", done: "done" }[level]}" aria-hidden="true"></span>`;

/** The marker beside a section's name. A finished section has none, nor does one not started once reminders are hidden. */
function navMark(level: SetupLevel) {
  if (level === "done" || (level === "not started" && !S.setupReminders)) return "";
  return `${setupMark(level)}<span class="sr-only">, ${level}</span>`;
}

/** Under a section's heading: why it needs attention. */
function attentionHtml(section: SetupSection) {
  const { level, reason } = setupStatus(lib)[section];
  return level === "needs attention" ? `<p class="attention">${setupMark(level)}<span>Needs attention: ${esc(reason)}</span></p>` : "";
}

/** The first things to set up. Shown until each has been started, or the person hides it. */
function gettingStartedHtml() {
  const status = setupStatus(lib);
  const steps: [SetupLevel, string, string][] = [
    [status.resume.level, 'data-tab="edit"', "Add your resume"],
    [status.settings.level, 'data-section="settings"', "Add your name and checks"],
    [status.apps.level, 'data-section="apps"', "Add a role you're applying for"],
  ];
  if (!S.setupReminders || !steps.some(([level]) => level === "not started")) return "";
  return `<section class="card" id="gettingStarted" aria-labelledby="gettingStartedH">
    <div class="bar"><h3 class="card-h" id="gettingStartedH">Getting started</h3><span class="spacer"></span><button class="btn small" data-act="setupreminders">Hide<span class="sr-only"> set-up reminders</span></button></div>
    <ul class="steps">${steps.map(([level, go, name]) => `<li>${setupMark(level)}<button class="link" ${go}>${name}</button><span class="hint">${LEVEL_TEXT[level]}</span></li>`).join("")}</ul>
  </section>`;
}
const remindersButtonText = () => `${S.setupReminders ? "Hide" : "Show"} set-up reminders`;

/* ---------- header, nav and banners ---------- */
function renderNav() {
  const active = lib.applications.filter((a) => isActive(a.status)).length;
  const items: [Section, string, string][] = [
    ["resume", "Resume", current()?.label || ""],
    ["apps", "Applications", String(active)],
    ["contacts", "Contacts", String(lib.contacts.length)],
    ["headline", "LinkedIn headline", curHeadline()?.label || ""],
    ["settings", "Settings and backup", ""],
  ];
  const status = setupStatus(lib);
  $("#nav")!.innerHTML = items
    .map(([id, name, n]) => `<button class="mtab" data-section="${id}"${S.section === id ? ' aria-current="page"' : ""}>${name}${n ? `<span class="n">${esc(n)}</span>` : ""}${navMark(status[id].level)}</button>`)
    .join("");
}

function bannersHtml() {
  const out: string[] = [];
  if (S.loadError)
    out.push(
      `<div class="banner danger" role="alert"><span>${esc(S.loadError)} A copy was set aside so it isn't lost. Restore a backup in Settings, or download the copy to ask for help.</span>${loaded.raw ? `<button class="btn small" data-act="rawcopy">Download the copy</button>` : ""}</div>`,
    );
  if (S.saveError) out.push(`<div class="banner danger" role="alert"><span>${esc(S.saveError)}</span><button class="btn small" data-act="backup">Download backup</button></div>`);
  if (!store) out.push(`<div class="banner danger" role="alert"><span>${esc(S.serverError || "The tracker can't save your data right now.")}</span></div>`);
  if (S.outOfDate) out.push(`<div class="banner danger" role="alert"><span>${esc(STALE_PAGE_MESSAGE)}</span><button class="btn small" data-act="reload">Reload page</button></div>`);
  if (S.news)
    out.push(
      `<div class="banner"><span>Updated to version ${esc(releaseOf(APP_VERSION))}.</span><span class="bar"><button class="btn small" data-act="seenews">See what's new</button><button class="btn small" data-act="dismissnews">Dismiss<span class="sr-only"> the update note</span></button></span></div>`,
    );
  const stale = !lib.lastBackupAt || daysSince(lib.lastBackupAt.slice(0, 10)) >= 14;
  if (hasData() && stale && S.section !== "settings")
    out.push(
      `<div class="banner"><span>${lib.lastBackupAt ? `Your last backup was ${fmtDate(lib.lastBackupAt)}.` : "You haven't saved a backup yet."} Your data lives in one file on this computer, so a backup file keeps it safe.</span><button class="btn small" data-act="backup">Download backup</button></div>`,
    );
  return out.join("");
}

/* ---------- resume ---------- */
function formatHelpHtml() {
  const rows: [string, string][] = [
    ["Your name, on the first line", "<code># Jordan Rivera</code>"],
    ["A section heading", "<code>## Experience</code>"],
    ["A company or school", "<code>### Brightline Payments</code>"],
    ["Two roles at one company", "One <code>###</code> line for the company, with a Tab and your years there if you like. Then each job title, a Tab and its dates, with its bullets under it."],
    ["A bullet point", "<code>* Led the redesign</code>"],
    ["Bold text, such as a key number", "<code>**31%**</code>"],
    ["Italic text, such as a publication title", "<code>*Nature*</code> or <code>_Nature_</code>, and <code>***both***</code> for bold italic"],
    ["Dates lined up on the right", "The job title, then the Tab key, then the dates. The title is shown in bold."],
    ["Contact details in smaller text", "Put them on the line right after your name"],
  ];
  const back = '<button class="btn small only-stacked" data-act="toeditor">Back to the editor</button>';
  return `<section class="side-panel" id="formatHelp" aria-label="Formatting help" tabindex="0"${S.helpOpen ? "" : " hidden"}>
    <h3 class="card-h">How to format your resume</h3>
    <div class="format-body">
      ${back}
      <p><strong>With an AI tool:</strong> copy these instructions, paste them into the AI tool you use, and add your resume at the end. Copy its answer into the editor and check it against your original. If a date isn't on the right, choose <strong>Tidy pasted text</strong>.</p>
      <div class="bar"><button class="btn small" data-act="copyai">Copy instructions for an AI tool</button></div>
      <p>This app sends nothing. Your resume goes to the AI tool you paste it into, under that tool's terms.</p>
      <p><strong>From Google Docs:</strong> choose File, then Download, then Markdown (.md). Open the downloaded file in a text editor and paste everything here. Headings come across if your resume uses Google Docs heading styles. If dates don't line up on the right, choose <strong>Tidy pasted text</strong>.</p>
      <p><strong>From Word or a PDF:</strong> paste it in, then add the marks below, or use an AI tool as above. You only do this once; later versions start from the last one.</p>
      <p>A few simple marks tell the preview and the PDF what each line is. Your resume stays plain text, so applicant tracking systems can read the PDF.</p>
      <table class="marks"><caption class="sr-only">Formatting marks</caption>
        <thead><tr><th scope="col">To get</th><th scope="col">Type</th></tr></thead>
        <tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join("")}</tbody></table>
      <p class="example-h"><strong>Example</strong> (the space before each date is a Tab):</p>
      <pre class="example">${esc(FORMAT_EXAMPLE)}</pre>
      <div class="bar"><button class="btn small" data-act="copyexample">Copy example</button><button class="btn small" data-act="examplepdf">Download example as PDF</button></div>
      ${back}
    </div>
  </section>`;
}

// One button per sample, under a visible label. The button text is the sample's label, so the
// visible text and the accessible name match. Each place that shows the group passes its own
// label id, so the ids stay unique if both ever appear on one screen.
function sampleButtons(labelId: string, extraClass = "") {
  const buttons = SAMPLES.map((s) => `<button class="btn" data-act="sample" data-id="${esc(s.id)}">${esc(s.label)}</button>`).join("");
  return `<div class="sample-pick${extraClass ? ` ${extraClass}` : ""}" role="group" aria-labelledby="${labelId}"><span id="${labelId}">Try it with a sample resume:</span>${buttons}</div>`;
}

function welcomeHtml() {
  return `<div class="empty-state">
    <h3>Start with your resume</h3>
    <p>Paste your resume into the editor and save it as your first version. Each time you tailor it, save a new version, then link it to the application or person it went to.</p>
    <p>Everything you enter is saved in a file on this computer. Nothing is sent anywhere.</p>
    <div class="bar"><button class="btn primary" data-tab="edit">Paste your resume</button><button class="btn" data-section="settings">Restore a backup</button></div>
    ${sampleButtons("samplePickWelcome")}
  </div>`;
}

const resumeDraftAtRisk = () => draftAtRisk(pref.get(DRAFT), versions().map((v) => v.content));
const hlDraftAtRisk = () => headlineDraftAtRisk(pref.get(HL_DRAFT), hlSorted().map((h) => h.text));

/** "Edit from this", or the question that replaces it when that would lose an unsaved draft. */
function editFromControl(act: "toedit" | "hledit", item: { id: string; label: string }, label: string, size = " small"): string {
  const id = esc(item.id);
  const asking = act === "toedit" ? S.askEdit === item.id && resumeDraftAtRisk() : S.askEditH === item.id && hlDraftAtRisk();
  if (!asking) return `<button class="btn${size}" data-act="${act}" data-id="${id}">${label}</button>`;
  return `<span class="hint" id="askEditHint">You have an unsaved draft. Editing from ${esc(item.label)} replaces it.</span><button class="btn${size} danger" data-act="${act}yes" data-id="${id}" aria-describedby="askEditHint">Replace my draft</button><button class="btn${size}" data-act="${act}no" data-id="${id}" aria-describedby="askEditHint">Keep my draft</button>`;
}

function delVControl(vid: string, curId: string) {
  const v = vById(vid)!;
  if (vid === curId) return `<span class="hint">The current version can't be deleted</span>`;
  const uses = [...appsFor(vid).map((a) => a.company), ...sharedWith(vid).map((c) => c.name)];
  if (uses.length) return `<span class="hint">Kept: sent to ${esc(uses.join(", "))}</span>`;
  if (S.delV === vid)
    return `<span class="hint">Delete ${esc(v.label)} permanently?</span><button class="btn small danger" data-act="delv" data-id="${esc(vid)}">Delete</button><button class="btn small" data-act="nodelv" data-id="${esc(vid)}">Keep</button>`;
  return `<button class="btn small danger" data-act="askdelv" data-id="${esc(vid)}">Delete ${esc(v.label)}</button>`;
}

function resumeHtml() {
  const vs = versions();
  const cur = current();
  const head = `<div class="work-head"><div><h2>Resume</h2><p class="sub">Save a new version whenever you tailor it, then link that version to where it went.</p>${attentionHtml("resume")}</div>
    <div class="bar">${cur ? `<span class="pill">Current: ${esc(cur.label)}</span><span class="pill muted">${fmtDate(cur.createdAt)}</span>` : ""}</div></div>`;
  const tabs: [ResumeTab, string][] = [
    ["preview", "Preview"],
    ["edit", "Edit"],
    ["history", `History (${vs.length})`],
    ["compare", "Compare"],
  ];
  const tabBar = `<div class="tabs" role="group" aria-label="Resume views">${tabs.map(([t, name]) => `<button class="tab" data-tab="${t}"${S.tab === t ? ' aria-current="true"' : ""}>${name}</button>`).join("")}</div>`;
  if (!cur && S.tab !== "edit") return head + welcomeHtml() + gettingStartedHtml();

  let body = "";
  if (S.tab === "preview" && cur) {
    const v = vById(S.view) || cur;
    const old = v.id !== cur.id;
    body = `${old ? `<div class="banner"><span>Viewing ${esc(v.label)} from ${fmtDate(v.createdAt)}. The current version is ${esc(cur.label)}.</span><span class="bar"><button class="btn small" data-act="setcur" data-id="${esc(v.id)}">Make ${esc(v.label)} current</button><button class="btn small" data-act="viewcur">Back to current</button></span></div>` : ""}
      <div class="bar"><button class="btn primary" data-act="pdf" data-id="${esc(v.id)}">Download PDF</button>
        <label class="inline-select">Page limit <select class="f" id="pageLimit">${pageLimitOptions()}</select></label>
        <button class="btn" data-act="copy" data-id="${esc(v.id)}">Copy as plain text</button>${editFromControl("toedit", v, "Edit from this version", "")}</div>
      <div class="bar">${v.note ? `<span class="hint">${esc(v.label)}: ${esc(v.note)}</span>` : ""}${sentTo(v.id)}</div>
      <p class="hint" id="pageCount" role="status">${esc(pageCountText(v.content))}</p>
      <div class="cols"><article class="sheet" id="previewSheet" aria-label="Resume ${esc(v.label)}">${renderMarkdown(v.content, pagesFor(v.content)?.pages?.starts)}</article>${sideHtml(v.content)}</div>`;
  } else if (S.tab === "edit") {
    const draft = pref.get(DRAFT);
    const text = draft ?? (cur ? cur.content : "");
    const nextName = nextVersionName(vs.map((v) => v.label));
    const saveReason = resumeSaveReason(resumeSaveBlocker(text, cur ? cur.content : null), cur);
    const openApps = lib.applications.filter((a) => isActive(a.status));
    S.helpOpen ??= !text.trim();
    const panel = S.helpOpen || S.draftPreview;
    body = `<div class="cols${panel ? " previewing" : ""}"><div class="editor">
        <label for="ed" class="field-label">Resume text</label>
        <p class="hint" id="edHint">In the editor, the Tab key types a tab. To leave the editor, press Esc and then Tab, or press Shift+Tab.</p>
        <div class="bar"><button class="btn small" data-act="tidy" aria-describedby="tidyHint">Tidy pasted text</button>${S.tidyUndo != null ? '<button class="btn small" data-act="untidy">Undo tidy</button>' : ""}<span class="spacer"></span>${panelButton("formathelp", S.helpOpen, "formatting help")}${panelButton("draftpreview", previewOn(), "draft preview")}</div>
        <p class="hint" id="tidyHint">Changes bullets such as • into *, joins bullet lines a PDF split, and puts a Tab before dates.</p>
        <textarea id="ed" spellcheck="true" aria-describedby="edHint">${esc(text)}</textarea>
        <div class="namebar">
          <label>Version name<input class="f" id="vLabel" value="${esc(nextName)}" aria-describedby="vLabel-err"></label>
          <p class="field-error" id="vLabel-err"></p>
        </div>
        <div class="savebar">
          <label>What changed?<input class="f" id="vNote" placeholder="e.g. Led with payments results"></label>
          <label>Tailored for<select class="f" id="vApp"><option value="">Not tied to an application</option>${openApps.map((a) => `<option value="${esc(a.id)}">${esc(a.company)} - ${esc(a.role)}</option>`).join("")}</select></label>
          <div class="bar savebtns"><button class="btn primary" data-act="savev" aria-describedby="vSaveHint"${saveReason ? ' aria-disabled="true"' : ""}>Save version</button><span id="discardSlot">${discardButton(text, cur)}</span></div>
        </div>
        <p class="hint save-hint" id="vSaveHint">${esc(resumeSaveHint(text, cur))}</p>
      </div>
      <div class="panel-col" id="panelCol"${panel ? "" : " hidden"}>
        ${formatHelpHtml()}
        <section class="side-panel" id="draftPreview" aria-label="Draft preview" tabindex="0"${previewOn() ? "" : " hidden"}>
          <h3 class="card-h">Draft preview</h3>
          <p class="hint" id="draftPageCount">${esc(draftCountText(text))}</p>
          <div class="sheet" id="draftSheet">${draftSheetHtml(text)}</div>
        </section>
      </div>
      <div id="liveSide">${sideHtml(text)}</div></div>`;
  } else if (S.tab === "history" && cur) {
    body = `<div class="hist">${vs
      .slice()
      .reverse()
      .map(
        (v) => `<div class="hrow">
        <span class="hlabel">${esc(v.label)}</span>
        <div><span class="hdate">${fmtDate(v.createdAt)}</span> ${v.id === cur.id ? '<span class="pill">current</span>' : ""}<p class="hnote">${esc(v.note || "No note")}</p>${sentTo(v.id)}</div>
        <div class="bar"><button class="btn small" data-act="view" data-id="${esc(v.id)}">Preview ${esc(v.label)}</button>
        ${v.id !== cur.id ? `<button class="btn small" data-act="setcur" data-id="${esc(v.id)}">Make current</button><button class="btn small" data-act="cmpcur" data-id="${esc(v.id)}">Compare with current</button>` : ""}
        ${editFromControl("toedit", v, "Edit from this")}${delVControl(v.id, cur.id)}</div></div>`,
      )
      .join("")}</div>`;
  } else if (cur) {
    if (vs.length < 2) return head + tabBar + `<div class="empty-state"><h3>Only one version so far</h3><p>Once you save a second version, you can compare any two here.</p></div>`;
    const a = vById(S.cmpA) || vs[vs.length - 2];
    const b = vById(S.cmpB) || cur;
    const opts = (sel: string) => vs.slice().reverse().map((v) => versionOption(v, v.id === sel)).join("");
    const d = lineDiff(a.content, b.content);
    body = `<div class="cmp-pick"><label for="cmpA">Older<select class="f" id="cmpA">${opts(a.id)}</select></label><label for="cmpB">Newer<select class="f" id="cmpB">${opts(b.id)}</select></label></div>
      <div class="bar"><span class="pill add">${d.add} lines added</span><span class="pill del">${d.del} lines removed</span><span class="hint">Unchanged stretches are collapsed.</span></div>
      <div class="diff">${d.html || '<div class="gap">These versions are identical.</div>'}</div>`;
  }
  // Only on the Preview tab, so it never pushes the editor down.
  return head + tabBar + (S.tab === "preview" ? gettingStartedHtml() : "") + body;
}

/* ---------- applications ---------- */
function appForm(a: Application | null) {
  const isNew = !a;
  const vs = versions().slice().reverse();
  const cur = current();
  const val = (k: keyof Application) => esc(a?.[k] ?? "");
  const sel = (id: string, list: readonly string[], v: string) => `<select class="f" id="${id}">${list.map((x) => `<option${x === v ? " selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
  const setups = lib.settings.workSetups.includes(a?.setup || "") || !a?.setup ? lib.settings.workSetups : [...lib.settings.workSetups, a.setup];
  return `<form class="appform${isNew ? " top" : ""}" novalidate id="appForm" data-id="${esc(a?.id || "new")}" aria-label="${isNew ? "New application" : "Edit " + esc(a.company)}">
    <label>Company<input class="f" id="fCompany" required value="${val("company")}"></label>
    <label>Role<input class="f" id="fRole" required value="${val("role")}"></label>
    <label>Status${sel("fStatus", STATUSES, a?.status || "Applied")}</label>
    <label>Date applied<input class="f" type="date" id="fApplied" value="${a ? val("appliedOn") : today()}"></label>
    <label>Resume version sent<select class="f" id="fVersion"><option value="">None yet</option>${vs.map((v) => versionOption(v, (a ? a.versionId : cur?.id) === v.id)).join("")}</select></label>
    <label>Work setup${sel("fSetup", setups, a?.setup || setups[0] || "")}</label>
    <label>Posted pay range<input class="f" id="fBase" placeholder="e.g. $150K - $180K" value="${val("base")}"></label>
    <label>Bonus or variable pay${sel("fBonus", BONUS_OPTIONS, a?.bonus || "Unknown")}</label>
    <label>Next step<input class="f" id="fNext" placeholder="e.g. Hiring manager screen" value="${val("nextStep")}"></label>
    <label>Next step date<input class="f" type="date" id="fNextDate" value="${val("nextDate")}"></label>
    <label>Referral or contact<input class="f" id="fContact" value="${val("contact")}"></label>
    <label>Posting link<input class="f" id="fUrl" type="url" placeholder="https://" value="${val("url")}"></label>
    <label class="wide">Notes<textarea class="f" id="fNotes" rows="3" placeholder="Reporting line, questions to ask">${val("notes")}</textarea></label>
    <div class="bar wide"><button class="btn primary" type="submit">${isNew ? "Add application" : "Save changes"}</button><button class="btn" type="button" data-act="cancelapp">Cancel</button><span class="spacer"></span>
      ${!isNew ? (S.confirmDel === a.id ? `<span class="hint">Delete this application?</span><button class="btn small danger" type="button" data-act="delapp" data-id="${esc(a.id)}">Delete</button><button class="btn small" type="button" data-act="nodel" data-id="${esc(a.id)}">Keep</button>` : `<button class="btn small danger" type="button" data-act="askdel" data-id="${esc(a.id)}">Delete application</button>`) : ""}</div>
  </form>`;
}

function appsHtml() {
  const apps = lib.applications;
  const active = apps.filter((a) => isActive(a.status)).length;
  const stages: [string, number][] = [["Active", active], ...STATUSES.map((s) => [s, apps.filter((a) => a.status === s).length] as [string, number])];
  const list = apps
    .filter((a) => S.filter === "All" || (S.filter === "Active" ? isActive(a.status) : a.status === S.filter))
    .sort((a, b) => Number(!isActive(a.status)) - Number(!isActive(b.status)) || b.updatedAt.localeCompare(a.updatedAt));
  const head = `<div class="work-head"><div><h2>Applications</h2><p class="sub">Each role you pursue, where it stands, and the resume version you sent.</p></div>
    <div class="bar"><button class="btn primary" data-act="newapp">Add application</button></div></div>`;
  const pipe = `<div class="pipeline" role="group" aria-label="Filter by stage">${stages
    .map(([s, n]) => `<button class="stage" data-filter="${s}" aria-pressed="${S.filter === s}"><b>${n}</b><span>${s}</span><span class="bar-c" style="background:${s === "Active" ? "var(--accent)" : `var(--st-${s.toLowerCase()})`}"></span></button>`)
    .join("")}</div>`;
  const rows = list
    .map((a) => {
      const v = vById(a.versionId);
      const flags = applicationFlags(a, lib.settings, today());
      const row = `<div class="app" id="app-${esc(a.id)}">
        <div class="c-main"><h3 class="co-name">${esc(a.company)}</h3><div class="role">${esc(a.role)}</div>
          ${flags.length ? `<div class="flags">${flags.map((f) => `<span class="pill warn">${esc(f)}</span>`).join("")}</div>` : ""}</div>
        <div class="meta c-mid"><span>Applied <b>${a.appliedOn ? fmtDate(a.appliedOn) : "-"}</b></span>
          <span>Resume ${v ? `<button class="link" data-act="viewver" data-id="${esc(v.id)}">${esc(v.label)}</button>` : "<b>not linked</b>"}${a.base ? ` · Pay <b>${esc(a.base)}</b>` : ""}</span>
          <span>${esc(a.setup)}${a.contact ? " · " + esc(a.contact) : ""}</span></div>
        <div class="meta c-next">${a.nextStep ? `<span>Next: <b>${esc(a.nextStep)}</b></span>` : `<span>No next step set</span>`}${a.nextDate ? `<span>${fmtDate(a.nextDate)}</span>` : ""}
          ${/^https?:\/\//i.test(a.url) ? `<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" class="link">Job posting<span class="sr-only"> for ${esc(a.company)} (opens in a new tab)</span></a>` : ""}</div>
        <div class="bar end"><span class="status s-${esc(a.status)}">${esc(a.status)}</span><button class="btn small" data-act="editapp" data-id="${esc(a.id)}" aria-expanded="${S.editing === a.id}">${S.editing === a.id ? "Close" : "Edit"}<span class="sr-only"> ${esc(a.company)}</span></button></div>
      </div>`;
      return row + (S.editing === a.id ? appForm(a) : "");
    })
    .join("");
  const empty = !apps.length
    ? `<div class="empty-state"><h3>No applications yet</h3><p>Add a role when you start pursuing it. Link the resume version you sent so you can see later exactly what each company received.</p><button class="btn primary" data-act="newapp">Add your first application</button></div>`
    : !list.length
      ? `<div class="empty-state"><h3>None in ${esc(S.filter)}</h3><p>Pick another stage above to see the rest.</p></div>`
      : "";
  return head + pipe + (S.editing === "new" ? appForm(null) : "") + (list.length ? `<div class="apps">${rows}</div>` : empty);
}

/* ---------- contacts ---------- */
function contactForm(c: Contact | null) {
  const isNew = !c;
  const val = (k: keyof Contact) => esc((c?.[k] as string) ?? "");
  const cur = current();
  const vs = versions().slice().reverse();
  return `<form class="appform${isNew ? " top" : ""}" novalidate id="contactForm" data-id="${esc(c?.id || "new")}" aria-label="${isNew ? "New contact" : "Edit " + esc(c.name)}">
    <label>Name<input class="f" id="cName" required value="${val("name")}"></label>
    <label>Company<input class="f" id="cCompany" value="${val("company")}"></label>
    <label>Title<input class="f" id="cTitle" value="${val("title")}"></label>
    <label>How you know them<input class="f" id="cRel" list="relList" value="${val("relationship")}">
      <datalist id="relList">${lib.settings.relationships.map((r) => `<option value="${esc(r)}">`).join("")}</datalist></label>
    <label>Email or LinkedIn<input class="f" id="cReach" value="${val("reach")}"></label>
    <label>Follow up on<input class="f" type="date" id="cFollow" value="${val("followUp")}"></label>
    ${isNew ? `<label>Resume version shared<select class="f" id="cVersion"><option value="">Not shared yet</option>${vs.map((v) => versionOption(v, v.id === cur?.id)).join("")}</select></label>
    <label>Date shared<input class="f" type="date" id="cDate" value="${today()}"></label>` : ""}
    <label class="wide">Notes<textarea class="f" id="cNotes" rows="2" placeholder="What you asked for, roles they might know about">${val("notes")}</textarea></label>
    <div class="bar wide"><button class="btn primary" type="submit">${isNew ? "Add contact" : "Save changes"}</button><button class="btn" type="button" data-act="cancelc">Cancel</button><span class="spacer"></span>
      ${!isNew ? (S.confirmDelC === c.id ? `<span class="hint">Delete this contact and their share history?</span><button class="btn small danger" type="button" data-act="delc" data-id="${esc(c.id)}">Delete</button><button class="btn small" type="button" data-act="nodelc" data-id="${esc(c.id)}">Keep</button>` : `<button class="btn small danger" type="button" data-act="askdelc" data-id="${esc(c.id)}">Delete contact</button>`) : ""}</div>
  </form>`;
}

function shareForm(c: Contact) {
  const cur = current();
  const vs = versions().slice().reverse();
  return `<form class="shareform" id="shareForm" data-id="${esc(c.id)}" aria-label="Log a resume shared with ${esc(c.name)}">
    <label>Version<select class="f" id="sVersion">${vs.map((v) => versionOption(v, v.id === cur?.id)).join("")}</select></label>
    <label>Date<input class="f" type="date" id="sDate" value="${today()}"></label>
    <label>Note<input class="f" id="sNote" placeholder="e.g. Sent after coffee chat"></label>
    <button class="btn primary" type="submit">Log share</button><button class="btn" type="button" data-act="cancelshare">Cancel</button>
  </form>`;
}

function contactsHtml() {
  const q = S.cFilter.trim().toLowerCase();
  const list = lib.contacts
    .filter((c) => !q || [c.name, c.company, c.title, c.relationship].some((x) => x.toLowerCase().includes(q)))
    .sort((a, b) => (lastShare(b)?.date || b.createdAt).localeCompare(lastShare(a)?.date || a.createdAt));
  const cur = current();
  const behind = lib.contacts.filter((c) => {
    const l = lastShare(c);
    return l && cur && l.versionId !== cur.id;
  }).length;
  const due = lib.contacts.filter((c) => c.followUp && c.followUp <= today()).length;
  const head = `<div class="work-head"><div><h2>Contacts</h2><p class="sub">People you've shared your resume with outside an application, and which versions each one has.</p></div>
    <div class="bar"><button class="btn primary" data-act="newc">Add contact</button></div></div>`;
  const summary = lib.contacts.length
    ? `<div class="bar"><label class="search"><span class="sr-only">Search contacts</span><input class="f" id="cSearch" type="search" placeholder="Search by name, company, or relationship" value="${esc(S.cFilter)}"></label>
      <span class="spacer"></span>${cur && behind ? `<span class="pill warn">${behind} have an older version than ${esc(cur.label)}</span>` : ""}${due ? `<span class="pill warn">${due} follow-up${due > 1 ? "s" : ""} due</span>` : ""}</div>`
    : "";
  const rows = list
    .map((c) => {
      const shares = c.shares.slice().sort((a, b) => b.date.localeCompare(a.date));
      const l = shares[0];
      const older = l && cur && l.versionId !== cur.id;
      const fu = c.followUp ? `<span${c.followUp <= today() ? ' class="stale"' : ""}>Follow up ${fmtDate(c.followUp)}${c.followUp <= today() ? " (due)" : ""}</span>` : "";
      const flags = [c.relationship ? `<span class="pill muted">${esc(c.relationship)}</span>` : "", older ? `<span class="pill warn">Has ${esc(vById(l.versionId)?.label || "an older version")}, current is ${esc(cur!.label)}</span>` : ""].join("");
      const row = `<div class="app" id="contact-${esc(c.id)}">
        <div class="c-main"><h3 class="co-name">${esc(c.name)}</h3><div class="role">${esc([c.title, c.company].filter(Boolean).join(", "))}</div>${flags ? `<div class="flags">${flags}</div>` : ""}</div>
        <div class="shares c-mid">${
          shares.length
            ? shares
                .map((s) => {
                  const v = vById(s.versionId);
                  return `<div class="sh">${v ? `<button class="link" data-act="viewver" data-id="${esc(v.id)}">${esc(v.label)}</button>` : "<b>deleted version</b>"}<span>${fmtDate(s.date)}</span>${s.note ? `<span>${esc(s.note)}</span>` : ""}<button class="x" data-act="rmshare" data-id="${esc(c.id)}" data-sid="${esc(s.id)}">remove<span class="sr-only"> this share</span></button></div>`;
                })
                .join("")
            : "<span>No resume shared yet</span>"
        }</div>
        <div class="meta c-next">${c.reach ? `<span>${esc(c.reach)}</span>` : ""}${fu}${l ? `<span>Last shared ${daysSince(l.date) <= 0 ? "today" : daysSince(l.date) + " days ago"}</span>` : ""}</div>
        <div class="bar end"><button class="btn small" data-act="shareto" data-id="${esc(c.id)}" aria-expanded="${S.shareFor === c.id}">${S.shareFor === c.id ? "Close" : "Log share"}<span class="sr-only"> with ${esc(c.name)}</span></button><button class="btn small" data-act="editc" data-id="${esc(c.id)}" aria-expanded="${S.editingC === c.id}">${S.editingC === c.id ? "Close" : "Edit"}<span class="sr-only"> ${esc(c.name)}</span></button></div>
      </div>`;
      return row + (S.shareFor === c.id ? shareForm(c) : "") + (S.editingC === c.id ? contactForm(c) : "");
    })
    .join("");
  const empty = !lib.contacts.length
    ? `<div class="empty-state"><h3>No contacts yet</h3><p>Add someone when you send them your resume, such as a former colleague who offered to pass it along. Each share records the version and date, so you know what they have if your resume changes later.</p><button class="btn primary" data-act="newc">Add your first contact</button></div>`
    : !list.length
      ? `<div class="empty-state"><h3>No matches</h3><p>No contact matches "${esc(S.cFilter)}".</p></div>`
      : "";
  return head + summary + (S.editingC === "new" ? contactForm(null) : "") + (list.length ? `<div class="apps">${rows}</div>` : empty);
}

/* ---------- LinkedIn headline ---------- */
function hlChecks(text: string) {
  const cur = current();
  return headlineChecks(text, lib.settings, cur ? { label: cur.label, content: cur.content } : null);
}
function delHControl(id: string, curId: string) {
  const h = hlById(id)!;
  if (id === curId) return `<span class="hint">The current headline can't be deleted</span>`;
  if (S.delH === id)
    return `<span class="hint">Delete ${esc(h.label)} permanently?</span><button class="btn small danger" data-act="delh" data-id="${esc(id)}">Delete</button><button class="btn small" data-act="nodelh" data-id="${esc(id)}">Keep</button>`;
  return `<button class="btn small danger" data-act="askdelh" data-id="${esc(id)}">Delete ${esc(h.label)}</button>`;
}
function headlineHtml() {
  const hs = hlSorted();
  const cur = curHeadline();
  const head = `<div class="work-head"><div><h2>LinkedIn headline</h2><p class="sub">Every headline you've used, when it changed, and why. LinkedIn allows ${HEADLINE_MAX} characters.</p>${attentionHtml("headline")}</div>
    <div class="bar">${cur ? `<span class="pill">Current: ${esc(cur.label)}</span>` : ""}<button class="btn primary" data-act="hlnew" aria-expanded="${S.hlEditing}">${S.hlEditing ? "Close editor" : "New version"}</button></div></div>`;
  let editor = "";
  if (S.hlEditing) {
    const text = pref.get(HL_DRAFT) ?? (cur ? cur.text : "");
    const len = [...text].length;
    const saveReason = headlineSaveReason(headlineSaveBlocker(text, cur ? cur.text : null), cur);
    editor = `<div class="cols"><div class="editor">
      <label for="hlEd" class="field-label">Headline</label>
      <textarea id="hlEd" maxlength="400" aria-describedby="hlCount">${esc(text)}</textarea>
      <div class="bar"><span class="count${len > HEADLINE_MAX ? " over" : ""}" id="hlCount">${len} of ${HEADLINE_MAX} characters</span></div>
      <div class="namebar">
        <label>Version name<input class="f" id="hlLabel" value="${esc(nextVersionName(hs.map((h) => h.label)))}" aria-describedby="hlLabel-err"></label>
        <p class="field-error" id="hlLabel-err"></p>
      </div>
      <div class="savebar three">
        <label>Why the change?<input class="f" id="hlNote" placeholder="e.g. Lead with payments for fintech roles"></label>
        <button class="btn primary" data-act="hlsave" aria-describedby="hlSaveHint"${saveReason ? ' aria-disabled="true"' : ""}>Save version</button></div>
      <p class="hint save-hint" id="hlSaveHint">${esc(saveReason)}</p>
    </div><div id="hlSide" class="side">${checksCard(hlChecks(text), "Draft checks")}</div></div>`;
  }
  if (!cur) return head + editor + (S.hlEditing ? "" : `<div class="empty-state"><h3>No headline saved yet</h3><p>Paste your current LinkedIn headline as v1, then save a new version each time you change it.</p><button class="btn primary" data-act="hlnew">Add your headline</button></div>`);
  const s = lib.settings;
  const preview = `<div class="cols"><div class="li-card">${s.name ? `<span class="li-name">${esc(s.name)}</span>` : ""}<span class="li-head">${esc(cur.text)}</span>${s.location ? `<span class="li-loc">${esc(s.location)}</span>` : ""}
      <div class="bar"><button class="btn" data-act="hlcopy" data-id="${esc(cur.id)}">Copy headline</button><span class="count">${[...cur.text].length} of ${HEADLINE_MAX} characters</span>${cur.note ? `<span class="hint">${esc(cur.label)}: ${esc(cur.note)}</span>` : ""}</div></div>
    <div class="side">${checksCard(hlChecks(cur.text))}</div></div>`;
  const hist = `<h3 class="sec-h">History (${hs.length})</h3>
    <div class="hist">${hs
      .slice()
      .reverse()
      .map(
        (h) => `<div class="hrow">
      <span class="hlabel">${esc(h.label)}</span>
      <div><span class="hdate">${fmtDate(h.createdAt)}</span> ${h.id === cur.id ? '<span class="pill">current</span>' : ""} <span class="count">${[...h.text].length} characters</span>
        <p class="hl-text">${esc(h.text)}</p>${h.note ? `<p class="hint">${esc(h.note)}</p>` : ""}</div>
      <div class="bar"><button class="btn small" data-act="hlcopy" data-id="${esc(h.id)}">Copy ${esc(h.label)}</button>
        ${h.id !== cur.id ? `<button class="btn small" data-act="hlsetcur" data-id="${esc(h.id)}">Make current</button><button class="btn small" data-act="hlcmp" data-id="${esc(h.id)}">Compare with current</button>` : ""}
        ${editFromControl("hledit", h, "Edit from this")}${delHControl(h.id, cur.id)}</div></div>`,
      )
      .join("")}</div>`;
  let cmp = "";
  if (hs.length > 1) {
    const a = hlById(S.hlCmpA) || hs[hs.length - 2];
    const b = hlById(S.hlCmpB) || cur;
    const opts = (sel: string) => hs.slice().reverse().map((h) => `<option value="${esc(h.id)}"${h.id === sel ? " selected" : ""}>${esc(h.label)} - ${fmtDate(h.createdAt)}</option>`).join("");
    cmp = `<h3 id="hlCompare" class="sec-h">Compare</h3>
      <div class="cmp-pick"><label for="hlA">Older<select class="f" id="hlA">${opts(a.id)}</select></label><label for="hlB">Newer<select class="f" id="hlB">${opts(b.id)}</select></label></div>
      <p class="hint">Removed words are struck through; added words are underlined.</p>
      <div class="card wd">${a.text === b.text ? '<span class="hint">These versions are identical.</span>' : wordDiff(a.text, b.text)}</div>`;
  }
  return head + editor + preview + hist + cmp;
}

/* ---------- settings and backup ---------- */
const listText = (xs: string[]) => xs.join(", ");
function settingsHtml() {
  const s = lib.settings;
  const err = (id: string) => S.settingsErrors.find((e) => e.id === id);
  const field = (id: string, label: string, hint: string, control: string) => {
    const e = err(id);
    return `<div class="field"><label for="${id}" class="field-label">${label}</label>${hint ? `<p class="hint" id="${id}-hint">${hint}</p>` : ""}${control}${e ? `<p class="field-error" id="${id}-err">${esc(e.msg)}</p>` : ""}</div>`;
  };
  const describe = (id: string, hint: boolean) => {
    const ids = [hint ? `${id}-hint` : "", err(id) ? `${id}-err` : ""].filter(Boolean).join(" ");
    return `${ids ? ` aria-describedby="${ids}"` : ""}${err(id) ? ' aria-invalid="true"' : ""}`;
  };
  const typed = (id: string, value: string) => S.settingsDraft?.[id] ?? value;
  const input = (id: string, value: string, hint = true, extra = "") => `<input class="f" id="${id}" value="${esc(typed(id, value))}"${describe(id, hint)}${extra}>`;
  const area = (id: string, value: string, hint = true) => `<textarea class="f" id="${id}" rows="3"${describe(id, hint)}>${esc(typed(id, value))}</textarea>`;
  const dashes = S.settingsDraft ? S.settingsDraft.sDashes === "1" : s.flagDashes;
  const errors = S.settingsErrors.length
    ? `<div class="banner danger" role="alert" id="settingsErrors"><div><p><strong>Please fix ${S.settingsErrors.length === 1 ? "this" : "these"} before saving:</strong></p><ul>${S.settingsErrors.map((e) => `<li><a href="#${e.id}">${esc(e.msg)}</a></li>`).join("")}</ul></div></div>`
    : "";
  const counts = `${lib.versions.length} resume version${lib.versions.length === 1 ? "" : "s"}, ${lib.applications.length} application${lib.applications.length === 1 ? "" : "s"}, ${lib.contacts.length} contact${lib.contacts.length === 1 ? "" : "s"}, ${lib.headlines.length} headline${lib.headlines.length === 1 ? "" : "s"}`;
  return `<div class="work-head"><div><h2>Settings and backup</h2><p class="sub">Your details and the checks run on your resume. These are saved on this computer too.</p>${attentionHtml("settings")}</div></div>
  <section class="panel" aria-labelledby="backupH">
    <h3 id="backupH" class="sec-h">Backup</h3>
    <p>Your data is saved only on this computer, in a file in the app's data folder: ${counts}. ${lib.lastBackupAt ? `Last backup: ${fmtDate(lib.lastBackupAt)}.` : "No backup saved yet."}</p>
    <p class="hint">A backup is a file you keep. Use it to move to another computer, or to recover if the data folder is lost. The app also keeps a copy of your data from each day you make changes, for the last 30 days.</p>
    <div class="bar"><button class="btn primary" data-act="backup"${hasData() ? "" : " disabled"}>Download backup</button>
      <label class="btn file-btn">Restore from a backup file<input type="file" id="restoreFile" accept=".json,application/json" class="sr-only"></label>
      ${hasData() ? "" : sampleButtons("samplePickSettings")}</div>
    ${S.pendingRestore ? `<div class="banner" role="alert"><span>Replace everything here with the backup? The backup has ${S.pendingRestore.versions.length} resume versions, ${S.pendingRestore.applications.length} applications and ${S.pendingRestore.contacts.length} contacts. What's here now will be lost unless you download a backup first.</span><span class="bar"><button class="btn small danger" data-act="restoreyes">Replace with backup</button><button class="btn small" data-act="restoreno">Cancel</button></span></div>` : ""}
  </section>
  <form class="panel settings" id="settingsForm" aria-labelledby="detailsH" novalidate>
    <h3 id="detailsH" class="sec-h">Your details and checks</h3>
    ${errors}
    ${field("sName", "Your name", "Used for the PDF file name and the headline preview.", input("sName", s.name))}
    ${field("sLocation", "Location", "Shown in the headline preview, as on LinkedIn.", input("sLocation", s.location))}
    ${field("sMust", "Must include", "Words every resume version should contain, such as your current employer. Separate with commas.", input("sMust", listText(s.mustInclude)))}
    ${field("sClaims", "Years of experience", "One per line, as you write it on your resume, for example: 12 in product. The check flags any version that says a different number.", area("sClaims", s.experienceClaims.map((c) => `${c.years} in ${c.area}`).join("\n")))}
    ${field("sTeams", "Team sizes", 'The numbers of direct reports on your resume, separated by commas. Any other "N direct reports" gets flagged.', input("sTeams", s.teamSizes.join(", "), true, ' inputmode="numeric"'))}
    ${field("sBulletsNewest", "Most bullets under your newest job", "The first job on your resume. Leave blank to turn this off.", input("sBulletsNewest", s.maxBulletsNewest ? String(s.maxBulletsNewest) : "", true, ' inputmode="numeric" autocomplete="off"'))}
    ${field("sBulletsEarlier", "Most bullets under each earlier job", "Every job after the first. Two titles at one company count as two jobs. Leave blank to turn this off.", input("sBulletsEarlier", s.maxBulletsEarlier ? String(s.maxBulletsEarlier) : "", true, ' inputmode="numeric" autocomplete="off"'))}
    ${field("sTone", "Words to avoid", 'Words you don\'t want in any version, separated by commas. To add your own advice, use a new line with a colon, such as "responsible for: use led or built".', area("sTone", formatAvoidWords(s.toneWords, s.toneAdvice)))}
    <div class="field"><label class="check-lbl"><input type="checkbox" id="sDashes"${dashes ? " checked" : ""}> Flag em and en dashes</label></div>
    ${field("sPay", "Lowest pay you're targeting", "Applications whose posted range tops out below this get a flag. Leave blank to turn this off.", input("sPay", s.payFloor ? String(s.payFloor) : "", true, ' inputmode="numeric" autocomplete="off"'))}
    ${field("sSetups", "Work setups", "The choices in the application form, separated by commas.", input("sSetups", listText(s.workSetups)))}
    ${field("sFlagged", "Work setups to flag", "Any of the setups above that you want a warning for, separated by commas.", input("sFlagged", listText(s.flaggedSetups)))}
    ${field("sRel", "Relationship suggestions", 'Suggestions for "How you know them" on contacts, separated by commas.', input("sRel", listText(s.relationships)))}
    <div class="bar"><button class="btn primary" type="submit">Save settings</button></div>
  </form>
  <section class="panel" aria-labelledby="remindersH">
    <h3 id="remindersH" class="sec-h">Set-up reminders</h3>
    <p>The Getting started list, and the markers on sections you haven't started.</p>
    <div class="bar"><button class="btn" data-act="setupreminders">${remindersButtonText()}</button></div>
  </section>
  ${newsHtml()}
  <section class="panel" aria-labelledby="wipeH">
    <h3 id="wipeH" class="sec-h">Delete everything</h3>
    <p>Removes all your data from this computer. This can't be undone, so download a backup first if you might want it later.</p>
    <div class="bar">${S.confirmWipe ? `<span class="hint">Delete all your data from this computer?</span><button class="btn small danger" data-act="wipeyes">Delete everything</button><button class="btn small" data-act="wipeno">Cancel</button>` : `<button class="btn danger" data-act="wipe"${hasData() ? "" : " disabled"}>Delete everything</button>`}</div>
  </section>`;
}

function readSettings(form: HTMLFormElement): { settings: Settings; errors: { id: string; msg: string }[] } {
  const g = (id: string) => (form.querySelector<HTMLInputElement>("#" + id)?.value || "").trim();
  const list = (id: string) => [...new Set(g(id).split(/[,\n]/).map((x) => x.trim()).filter(Boolean))];
  const errors: { id: string; msg: string }[] = [];
  const claims = g("sClaims")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(\d+)\s*\+?\s*(?:years?\s+)?(?:of\s+)?(?:experience\s+)?in\s+(.+)$/i);
      if (!m) errors.push({ id: "sClaims", msg: `Years of experience: write "${line}" like "12 in product".` });
      return m ? { years: Number(m[1]), area: m[2].trim() } : null;
    })
    .filter((c): c is { years: number; area: string } => !!c);
  const teamRaw = list("sTeams");
  const teams = teamRaw.map(Number);
  if (teams.some((n) => !Number.isInteger(n) || n <= 0)) errors.push({ id: "sTeams", msg: "Team sizes: use whole numbers, such as 3, 5." });
  const bulletLimit = (id: string, label: string) => {
    const typed = g(id);
    if (!typed) return 0;
    if (/^\d+$/.test(typed) && Number(typed) > 0) return Number(typed);
    errors.push({ id, msg: `${label}: use a whole number above 0, such as 6, or leave it blank.` });
    return 0;
  };
  const maxBulletsNewest = bulletLimit("sBulletsNewest", "Most bullets under your newest job");
  const maxBulletsEarlier = bulletLimit("sBulletsEarlier", "Most bullets under each earlier job");
  const avoid = readAvoidWords(g("sTone"));
  for (const line of avoid.missingWord) errors.push({ id: "sTone", msg: `Words to avoid: add a word before the colon in "${line}".` });
  const payRaw = g("sPay").replace(/[$,\s]/g, "");
  let pay = 0;
  if (payRaw) {
    const m = payRaw.match(/^(\d+(?:\.\d+)?)([kK])?$/);
    if (!m) errors.push({ id: "sPay", msg: "Lowest pay: enter an amount such as 150000 or 150K." });
    else pay = Math.round(parseFloat(m[1]) * (m[2] || parseFloat(m[1]) < 1000 ? 1000 : 1));
  }
  const setups = list("sSetups");
  if (!setups.length) errors.push({ id: "sSetups", msg: "Work setups: add at least one, such as Remote." });
  return {
    settings: {
      name: g("sName"),
      location: g("sLocation"),
      mustInclude: list("sMust"),
      experienceClaims: claims,
      teamSizes: teams.filter((n) => Number.isInteger(n) && n > 0),
      toneWords: avoid.words,
      toneAdvice: avoid.advice,
      flagDashes: !!form.querySelector<HTMLInputElement>("#sDashes")?.checked,
      maxBulletsNewest,
      maxBulletsEarlier,
      pageLimit: lib.settings.pageLimit,
      payFloor: pay,
      workSetups: setups,
      flaggedSetups: list("sFlagged"),
      relationships: list("sRel"),
    },
    errors,
  };
}

/* ---------- render ---------- */
/** Remembers which control had focus, so keyboard users don't lose their place when the page redraws. */
function focusKey(el: Element | null): string | null {
  if (!(el instanceof HTMLElement) || !$("#app")?.contains(el)) return null;
  if (el.id) return "#" + CSS.escape(el.id);
  const parts = ["section", "tab", "filter", "act", "id", "sid"].filter((k) => el.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(el.dataset[k]!)}"]`);
  return parts.length ? parts.join("") : null;
}

function render(focusTarget?: string) {
  const key = focusTarget || focusKey(document.activeElement);
  if (S.section !== "resume" || S.tab !== "edit") S.helpOpen = null;
  renderNav();
  $("#banners")!.innerHTML = bannersHtml();
  const html = { resume: resumeHtml, apps: appsHtml, contacts: contactsHtml, headline: headlineHtml, settings: settingsHtml }[S.section]();
  $("#work")!.innerHTML = html;
  $("#work h2")?.setAttribute("tabindex", "-1");
  void updatePages();
  if (key) {
    const el = document.querySelector<HTMLElement>(key);
    if (el) el.focus({ preventScroll: true });
    else if (focusTarget === undefined && !document.activeElement?.closest("#app")) $("#work h2")?.focus();
  }
}

/** The version in use and what changed in it, with earlier versions folded away. */
function newsHtml() {
  const [latest, ...earlier] = releasesUpTo(APP_VERSION);
  const list = (r: (typeof earlier)[number]) => `<ul class="news">${r.changes.map((c) => `<li><strong>${esc(c.title)}.</strong> ${esc(c.text)}</li>`).join("")}</ul>`;
  return `<section class="panel" aria-labelledby="newsH">
    <h3 id="newsH" class="sec-h" tabindex="-1">What's new</h3>
    <p>You're using version ${esc(APP_VERSION)}.</p>
    ${latest ? list(latest) : ""}
    ${earlier.length ? `<details><summary>Earlier versions</summary>${earlier.map((r) => `<h4>Version ${esc(r.version)}</h4>${list(r)}`).join("")}</details>` : ""}
  </section>`;
}

/** Moves focus to the section heading after switching sections, the way a new page would. */
function goTo(section: Section) {
  S.section = section;
  S.settingsDraft = null;
  S.settingsErrors = [];
  pref.set("section", section);
  history.replaceState(null, "", "#" + section);
  render("#work h2");
}

/* ---------- actions ---------- */
async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    announce("Copied.");
  } catch {
    announce("Copying didn't work in this browser. Select the text and copy it instead.", "error");
  }
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadBackup() {
  const now = new Date();
  download(new Blob([exportBackup(lib, now)], { type: "application/json" }), backupFilename(now));
  commit((l) => (l.lastBackupAt = now.toISOString()), `Backup downloaded as ${backupFilename(now)}. Keep it somewhere safe, such as a cloud drive.`);
}

function downloadVersionPdf(btn: HTMLButtonElement, vid: string) {
  const v = vById(vid);
  if (!v) return;
  const name = (lib.settings.name || "Resume").replace(/[\\/:*?"<>|]/g, "");
  return downloadPdf(btn, v.content, lib.settings.pageLimit, `${name} Resume ${v.label.replace(/[\\/:*?"<>|]/g, "")}.pdf`);
}

async function downloadPdf(btn: HTMLButtonElement, md: string, limit: number, filename: string) {
  btn.disabled = true;
  announce("Building PDF...");
  try {
    const { makeResumePdf } = await import("../lib/pdf");
    const res = await makeResumePdf(md, limit, BASE);
    download(res.blob, filename);
    if (res.fit) announce(`PDF downloaded (${pages(res.pages)}).`);
    else
      announce(
        `Too long for ${pages(limit)} at a readable size, so the PDF is ${pages(res.pages)}. Trim a bullet or two, or raise the page limit, and try again.`,
        "error",
      );
  } catch (err) {
    if (isStalePageError(err)) {
      // Not a real PDF problem: the app was updated after this page opened. Reloading fixes it.
      S.outOfDate = true;
      announce(STALE_PAGE_MESSAGE, "error");
      render('[data-act="reload"]');
    } else announce("Couldn't build the PDF: " + (err as Error).message, "error");
  } finally {
    btn.disabled = false;
    // Turning the button off drops keyboard focus, so put it back unless it has moved somewhere else.
    if (document.activeElement === document.body) btn.focus({ preventScroll: true });
  }
}

function saveVersion() {
  const content = $<HTMLTextAreaElement>("#ed")!.value;
  const blocker = resumeSaveBlocker(content, current()?.content ?? null);
  if (blocker === "empty") return announce("Paste your resume first.", "error");
  const label = $<HTMLInputElement>("#vLabel")!.value.trim();
  const note = $<HTMLInputElement>("#vNote")!.value.trim();
  const app = lib.applications.find((a) => a.id === $<HTMLSelectElement>("#vApp")!.value);
  const cur = current();
  if (blocker === "unchanged" && cur) return announce(`No changes since ${cur.label}.`, "error");
  const n = (versions().slice(-1)[0]?.n || 0) + 1;
  const id = newId();
  const now = new Date().toISOString();
  const existing = versions().map((v) => v.label);
  const name = label || nextVersionName(existing);
  if (rejectDuplicateName($<HTMLInputElement>("#vLabel")!, name, existing)) return;
  const ok = commit(
    (l) => {
      l.versions.push({ id, n, label: name, note: note || (app ? `Tailored for ${app.company}` : ""), content, createdAt: now });
      l.currentVersion = id;
      const a = app && l.applications.find((x) => x.id === app.id);
      if (a) Object.assign(a, { versionId: id, updatedAt: now });
    },
    `Saved ${name} as your current version${app ? ` and linked it to ${app.company}` : ""}.`,
  );
  if (ok) {
    pref.del(DRAFT);
    S.view = null;
    S.tab = "preview";
    pref.set("tab", "preview");
    render(".tab[data-tab=preview]");
  }
}

function saveApp(form: HTMLFormElement) {
  const g = (id: string) => (form.querySelector<HTMLInputElement>("#" + id)?.value || "").trim();
  const now = new Date().toISOString();
  const data = {
    company: g("fCompany"),
    role: g("fRole"),
    status: g("fStatus") as Application["status"],
    appliedOn: g("fApplied"),
    versionId: g("fVersion"),
    setup: g("fSetup"),
    base: g("fBase"),
    bonus: g("fBonus"),
    nextStep: g("fNext"),
    nextDate: g("fNextDate"),
    contact: g("fContact"),
    url: g("fUrl"),
    notes: g("fNotes"),
    updatedAt: now,
  };
  const missing = !data.company ? "fCompany" : !data.role ? "fRole" : null;
  if (missing) {
    const el = form.querySelector<HTMLInputElement>("#" + missing)!;
    el.setAttribute("aria-invalid", "true");
    el.focus();
    return announce(`Add a ${missing === "fCompany" ? "company" : "role"} first.`, "error");
  }
  const id = form.dataset.id!;
  const isNew = id === "new";
  const newAppId = newId();
  const ok = commit((l) => {
    if (isNew) l.applications.push({ ...data, id: newAppId, createdAt: now });
    else Object.assign(l.applications.find((a) => a.id === id)!, data);
  }, `${isNew ? "Added" : "Saved"} ${data.company}.`);
  if (ok) {
    S.editing = null;
    render(`[data-act="editapp"][data-id="${CSS.escape(isNew ? newAppId : id)}"]`);
  }
}

function saveContact(form: HTMLFormElement) {
  const g = (id: string) => (form.querySelector<HTMLInputElement>("#" + id)?.value || "").trim();
  const now = new Date().toISOString();
  const data = { name: g("cName"), company: g("cCompany"), title: g("cTitle"), relationship: g("cRel"), reach: g("cReach"), followUp: g("cFollow"), notes: g("cNotes"), updatedAt: now };
  if (!data.name) {
    const el = form.querySelector<HTMLInputElement>("#cName")!;
    el.setAttribute("aria-invalid", "true");
    el.focus();
    return announce("Add a name first.", "error");
  }
  const id = form.dataset.id!;
  const isNew = id === "new";
  const cid = newId();
  const vid = g("cVersion");
  const ok = commit((l) => {
    if (isNew) l.contacts.push({ ...data, id: cid, createdAt: now, shares: vid ? [{ id: newId(), versionId: vid, date: g("cDate") || today(), note: "" }] : [] });
    else Object.assign(l.contacts.find((c) => c.id === id)!, data);
  }, isNew ? `Added ${data.name}${vid ? ` with ${vById(vid)?.label} shared` : ""}.` : `Saved ${data.name}.`);
  if (ok) {
    S.editingC = null;
    render(`[data-act="editc"][data-id="${CSS.escape(isNew ? cid : id)}"]`);
  }
}

function logShare(form: HTMLFormElement) {
  const cid = form.dataset.id!;
  const c = lib.contacts.find((x) => x.id === cid);
  const versionId = form.querySelector<HTMLSelectElement>("#sVersion")!.value;
  if (!c || !versionId) return announce("Save a resume version first.", "error");
  const entry = { id: newId(), versionId, date: form.querySelector<HTMLInputElement>("#sDate")!.value || today(), note: form.querySelector<HTMLInputElement>("#sNote")!.value.trim() };
  const ok = commit((l) => {
    const x = l.contacts.find((y) => y.id === cid)!;
    x.shares.push(entry);
    x.updatedAt = new Date().toISOString();
  }, `Logged ${vById(versionId)?.label} shared with ${c.name}.`);
  if (ok) {
    S.shareFor = null;
    render(`[data-act="shareto"][data-id="${CSS.escape(cid)}"]`);
  }
}

function saveHeadline() {
  const text = normalizeHeadline($<HTMLTextAreaElement>("#hlEd")!.value || "");
  const cur = curHeadline();
  const blocker = headlineSaveBlocker(text, cur ? cur.text : null);
  if (blocker === "empty") return announce("Add the headline text first.", "error");
  if (blocker === "unchanged" && cur) return announce(`Same as ${cur.label}.`, "error");
  const n = (hlSorted().slice(-1)[0]?.n || 0) + 1;
  const existing = hlSorted().map((h) => h.label);
  const label = $<HTMLInputElement>("#hlLabel")!.value.trim() || nextVersionName(existing);
  if (rejectDuplicateName($<HTMLInputElement>("#hlLabel")!, label, existing)) return;
  const note = $<HTMLInputElement>("#hlNote")!.value.trim();
  const id = newId();
  const ok = commit(
    (l) => {
      l.headlines.push({ id, n, label, text, note, createdAt: new Date().toISOString() });
      l.currentHeadline = id;
    },
    `Saved ${label} as your current headline.`,
  );
  if (ok) {
    pref.del(HL_DRAFT);
    S.hlEditing = false;
    render('[data-act="hlnew"]');
  }
}

function handleAction(el: HTMLElement) {
  const id = el.dataset.id || "";
  const a = el.dataset.act;
  switch (a) {
    case "view":
      S.view = id;
      S.tab = "preview";
      return render(".tab[data-tab=preview]");
    case "viewver":
      S.view = id === current()?.id ? null : id;
      S.tab = "preview";
      S.section = "resume";
      pref.set("section", "resume");
      return render("#work h2");
    case "viewcur":
      S.view = null;
      return render(".tab[data-tab=preview]");
    case "setcur": {
      const v = vById(id);
      if (v) commit((l) => (l.currentVersion = id), `${v.label} is now your current version.`);
      S.view = null;
      return render(".tab[aria-current]");
    }
    case "askdelv":
      S.delV = id;
      return render(`[data-act="delv"][data-id="${CSS.escape(id)}"]`);
    case "nodelv":
      S.delV = null;
      return render(`[data-act="askdelv"][data-id="${CSS.escape(id)}"]`);
    case "delv": {
      const v = vById(id);
      if (!v || id === current()?.id) return;
      S.delV = null;
      if (S.view === id) S.view = null;
      commit((l) => (l.versions = l.versions.filter((x) => x.id !== id)), `Deleted ${v.label}.`);
      return render(".tab[aria-current]");
    }
    case "cmpcur":
      S.cmpA = id;
      S.cmpB = current()?.id || null;
      S.tab = "compare";
      return render(".tab[data-tab=compare]");
    case "toeditno":
      S.askEdit = null;
      return render(`[data-act="toedit"][data-id="${CSS.escape(id)}"]`);
    case "toedit":
    case "toedityes": {
      const v = vById(id);
      if (!v) return;
      if (a === "toedit" && resumeDraftAtRisk()) {
        S.askEdit = v.id;
        return render('[data-act="toeditno"]');
      }
      S.askEdit = null;
      S.tidyUndo = null;
      pref.set(DRAFT, v.content);
      S.discarded = null;
      S.tab = "edit";
      return render("#ed");
    }
    case "tidy": {
      const cur = current();
      const before = pref.get(DRAFT) ?? (cur ? cur.content : "");
      const r = tidyPasted(before);
      if (r.text === before) return announce("Nothing to tidy.");
      S.tidyUndo = before;
      S.discarded = null;
      pref.set(DRAFT, r.text);
      render('[data-act="tidy"]');
      const parts: string[] = [];
      if (r.bullets) parts.push(`${r.bullets} ${r.bullets === 1 ? "bullet" : "bullets"} changed to *`);
      if (r.joined) parts.push(`${r.joined} ${r.joined === 1 ? "line" : "lines"} joined`);
      if (r.tabs) parts.push(`${r.tabs} ${r.tabs === 1 ? "Tab" : "Tabs"} added before dates`);
      announce(`Tidied: ${parts.join(", ")}. Undo tidy puts it back.`);
      return;
    }
    case "untidy":
      if (S.tidyUndo != null) {
        pref.set(DRAFT, S.tidyUndo);
        S.tidyUndo = null;
        render('[data-act="tidy"]');
        announce("Tidy undone.");
      }
      return;
    case "draftpreview": {
      const show = !previewOn();
      S.draftPreview = show;
      S.helpOpen = false;
      pref.set("draftPreview", show ? "shown" : "hidden");
      return updatePanel();
    }
    case "setupreminders":
      S.setupReminders = !S.setupReminders;
      pref.set("setupReminders", S.setupReminders ? "shown" : "hidden");
      if (S.section === "settings") {
        // Updated in place, so anything typed in the form below stays.
        renderNav();
        el.textContent = remindersButtonText();
      } else render("#work h2");
      return announce(S.setupReminders ? "Set-up reminders are on." : "Set-up reminders hidden. You can bring them back in Settings.");
    case "seenews":
    case "dismissnews":
      S.news = false;
      pref.set("seenVersion", APP_VERSION);
      if (a === "seenews" && S.section !== "settings") goTo("settings");
      // Only the notices are redrawn, so anything typed in the section stays.
      else $("#banners")!.innerHTML = bannersHtml();
      if (a === "seenews") $("#newsH")!.scrollIntoView();
      $(a === "seenews" ? "#newsH" : "#work h2")!.focus({ preventScroll: true });
      return;
    case "formathelp":
      S.helpOpen = !S.helpOpen;
      updatePanel();
      // On a narrow window the help is below the editor, out of sight, so go to its first line.
      if (S.helpOpen && matchMedia("(max-width: 980px)").matches) {
        $("#formatHelp")!.focus({ preventScroll: true });
        $("#formatHelp")!.scrollIntoView();
      }
      return;
    case "toeditor":
      $("#ed")!.focus();
      return;
    case "discard":
      S.discarded = pref.get(DRAFT);
      S.tidyUndo = null;
      pref.del(DRAFT);
      render('[data-act="undiscard"]');
      return announce("Draft discarded. Undo discard brings it back.");
    case "undiscard":
      if (S.discarded != null) {
        pref.set(DRAFT, S.discarded);
        S.discarded = null;
        render('[data-act="discard"]');
        announce("Your draft is back.");
      }
      return;
    case "savev":
      return saveVersion();
    case "copyai":
      copyText(AI_INSTRUCTIONS);
      return;
    case "copyexample":
      copyText(FORMAT_EXAMPLE);
      return;
    case "copy": {
      const v = vById(id);
      if (v) copyText(plain(v.content));
      return;
    }
    case "pdf":
      return void downloadVersionPdf(el as HTMLButtonElement, id);
    case "examplepdf":
      return void downloadPdf(el as HTMLButtonElement, FORMAT_EXAMPLE, 1, "formatting-example.pdf");
    case "openapp":
      S.section = "apps";
      S.filter = "All";
      S.editing = id;
      render("#fCompany");
      $("#app-" + CSS.escape(id))?.scrollIntoView({ block: "start" });
      return;
    case "newapp":
      S.editing = "new";
      S.confirmDel = null;
      return render("#fCompany");
    case "editapp":
      S.editing = S.editing === id ? null : id;
      S.confirmDel = null;
      return render(S.editing ? "#fCompany" : undefined);
    case "cancelapp": {
      const was = S.editing;
      S.editing = null;
      S.confirmDel = null;
      return render(was && was !== "new" ? `[data-act="editapp"][data-id="${CSS.escape(was)}"]` : '[data-act="newapp"]');
    }
    case "askdel":
      S.confirmDel = id;
      return render(`[data-act="delapp"][data-id="${CSS.escape(id)}"]`);
    case "nodel":
      S.confirmDel = null;
      return render(`[data-act="askdel"][data-id="${CSS.escape(id)}"]`);
    case "delapp": {
      const app = lib.applications.find((x) => x.id === id);
      S.editing = null;
      S.confirmDel = null;
      commit((l) => (l.applications = l.applications.filter((x) => x.id !== id)), `Deleted ${app?.company || "the application"}.`);
      return render('[data-act="newapp"]');
    }
    case "opencontact":
      S.section = "contacts";
      S.cFilter = "";
      S.editingC = null;
      render(`[data-act="editc"][data-id="${CSS.escape(id)}"]`);
      $("#contact-" + CSS.escape(id))?.scrollIntoView({ block: "start" });
      return;
    case "newc":
      S.editingC = "new";
      S.shareFor = null;
      S.confirmDelC = null;
      return render("#cName");
    case "editc":
      S.editingC = S.editingC === id ? null : id;
      S.shareFor = null;
      S.confirmDelC = null;
      return render(S.editingC ? "#cName" : undefined);
    case "cancelc": {
      const was = S.editingC;
      S.editingC = null;
      S.confirmDelC = null;
      return render(was && was !== "new" ? `[data-act="editc"][data-id="${CSS.escape(was)}"]` : '[data-act="newc"]');
    }
    case "shareto":
      if (!versions().length) return announce("Save a resume version first, then you can log who you shared it with.", "error");
      S.shareFor = S.shareFor === id ? null : id;
      S.editingC = null;
      return render(S.shareFor ? "#sVersion" : undefined);
    case "cancelshare": {
      const was = S.shareFor;
      S.shareFor = null;
      return render(was ? `[data-act="shareto"][data-id="${CSS.escape(was)}"]` : undefined);
    }
    case "rmshare": {
      const sid = el.dataset.sid;
      commit((l) => {
        const c = l.contacts.find((x) => x.id === id);
        if (c) c.shares = c.shares.filter((s) => s.id !== sid);
      }, "Share removed.");
      return render(`[data-act="shareto"][data-id="${CSS.escape(id)}"]`);
    }
    case "askdelc":
      S.confirmDelC = id;
      return render(`[data-act="delc"][data-id="${CSS.escape(id)}"]`);
    case "nodelc":
      S.confirmDelC = null;
      return render(`[data-act="askdelc"][data-id="${CSS.escape(id)}"]`);
    case "delc": {
      const c = lib.contacts.find((x) => x.id === id);
      S.editingC = null;
      S.confirmDelC = null;
      commit((l) => (l.contacts = l.contacts.filter((x) => x.id !== id)), `Deleted ${c?.name || "the contact"}.`);
      return render('[data-act="newc"]');
    }
    case "hlnew":
      S.hlEditing = !S.hlEditing;
      return render(S.hlEditing ? "#hlEd" : '[data-act="hlnew"]');
    case "hleditno":
      S.askEditH = null;
      return render(`[data-act="hledit"][data-id="${CSS.escape(id)}"]`);
    case "hledit":
    case "hledityes": {
      const h = hlById(id);
      if (!h) return;
      if (a === "hledit" && hlDraftAtRisk()) {
        S.askEditH = h.id;
        return render('[data-act="hleditno"]');
      }
      S.askEditH = null;
      pref.set(HL_DRAFT, h.text);
      S.hlEditing = true;
      render("#hlEd");
      scrollTo(0, 0);
      return;
    }
    case "hlsave":
      return saveHeadline();
    case "hlsetcur": {
      const h = hlById(id);
      if (h) commit((l) => (l.currentHeadline = id), `${h.label} is now your current headline.`);
      return render('[data-act="hlcopy"]');
    }
    case "hlcmp":
      S.hlCmpA = id;
      S.hlCmpB = curHeadline()?.id || null;
      render("#hlA");
      $("#hlCompare")?.scrollIntoView({ block: "start" });
      return;
    case "hlcopy": {
      const h = hlById(id);
      if (h) copyText(h.text);
      return;
    }
    case "askdelh":
      S.delH = id;
      return render(`[data-act="delh"][data-id="${CSS.escape(id)}"]`);
    case "nodelh":
      S.delH = null;
      return render(`[data-act="askdelh"][data-id="${CSS.escape(id)}"]`);
    case "delh": {
      const h = hlById(id);
      if (!h || id === curHeadline()?.id) return;
      S.delH = null;
      commit((l) => (l.headlines = l.headlines.filter((x) => x.id !== id)), `Deleted headline ${h.label}.`);
      return render('[data-act="hlnew"]');
    }
    case "backup":
      return downloadBackup();
    case "reload":
      // If a change is still on its way to the disk, the browser asks before leaving (see beforeunload).
      location.reload();
      return;
    case "rawcopy":
      if (loaded.raw) download(new Blob([loaded.raw], { type: "application/json" }), "job-search-unreadable-data.json");
      return;
    case "sample": {
      if (hasData()) return;
      const sample = SAMPLES.find((s) => s.id === id) ?? SAMPLES[0];
      commit((l) => Object.assign(l, sample.build()), `Loaded a sample resume for a made-up ${sample.role}. Delete it in Settings when you're ready to add your own.`);
      S.tab = "preview";
      return goTo("resume");
    }
    case "restoreyes":
      if (!S.pendingRestore) return;
      commit((l) => Object.assign(l, emptyLibrary(), S.pendingRestore), "Backup restored.");
      S.pendingRestore = null;
      S.loadError = null;
      return render('[data-act="backup"]');
    case "restoreno":
      S.pendingRestore = null;
      announce("Restore cancelled. Nothing changed.");
      return render("#restoreFile");
    case "wipe":
      S.confirmWipe = true;
      return render('[data-act="wipeyes"]');
    case "wipeno":
      S.confirmWipe = false;
      return render('[data-act="wipe"]');
    case "wipeyes":
      S.confirmWipe = false;
      S.loadError = null;
      commit((l) => Object.assign(l, emptyLibrary()), "All your data was deleted.");
      pref.del(DRAFT);
      pref.del(HL_DRAFT);
      S.discarded = null;
      return render("#work h2");
  }
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  const t = e.target as HTMLElement;
  const sec = t.closest<HTMLElement>("[data-section]");
  if (sec) return goTo(sec.dataset.section as Section);
  const tab = t.closest<HTMLElement>("[data-tab]");
  if (tab) {
    S.tab = tab.dataset.tab as ResumeTab;
    pref.set("tab", S.tab);
    if (S.tab !== "preview") S.view = null;
    if (S.section !== "resume") S.section = "resume";
    return render(S.tab === "edit" && !current() ? "#ed" : `.tab[data-tab="${S.tab}"]`);
  }
  const fl = t.closest<HTMLElement>("[data-filter]");
  if (fl) {
    S.filter = fl.dataset.filter!;
    pref.set("filter", S.filter);
    return render();
  }
  const act = t.closest<HTMLElement>("[data-act]");
  if (act && !(act as HTMLButtonElement).disabled) handleAction(act);
});

document.addEventListener("submit", (e) => {
  const form = e.target as HTMLFormElement;
  e.preventDefault();
  if (form.id === "appForm") saveApp(form);
  else if (form.id === "contactForm") saveContact(form);
  else if (form.id === "shareForm") logShare(form);
  else if (form.id === "settingsForm") {
    const { settings, errors } = readSettings(form);
    S.settingsErrors = errors;
    S.settingsDraft = errors.length
      ? Object.fromEntries([...form.querySelectorAll<HTMLInputElement>("input, textarea")].map((el) => [el.id, el.type === "checkbox" ? (el.checked ? "1" : "0") : el.value]))
      : null;
    if (errors.length) {
      render("#settingsErrors");
      $("#settingsErrors")?.setAttribute("tabindex", "-1");
      $("#settingsErrors")?.focus();
      return;
    }
    commit((l) => (l.settings = settings), "Settings saved.");
  }
});

document.addEventListener("change", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.id === "pageLimit") {
    const n = Number(t.value);
    commit((l) => (l.settings.pageLimit = n), n ? `PDFs will fit within ${pages(n)}.` : "PDFs will use as many pages as the resume needs.");
  }
  if (t.id === "hlA" || t.id === "hlB") {
    S.hlCmpA = $<HTMLSelectElement>("#hlA")!.value;
    S.hlCmpB = $<HTMLSelectElement>("#hlB")!.value;
    render();
  }
  if (t.id === "cmpA" || t.id === "cmpB") {
    S.cmpA = $<HTMLSelectElement>("#cmpA")!.value;
    S.cmpB = $<HTMLSelectElement>("#cmpB")!.value;
    render();
  }
  if (t.id === "restoreFile" && t.files?.[0]) {
    t.files[0]
      .text()
      .then((text) => {
        const restored = parseBackup(text);
        if (!hasData() && !S.loadError) {
          commit((l) => Object.assign(l, restored), "Backup restored.");
          return;
        }
        S.pendingRestore = restored;
        render('[data-act="restoreyes"]');
      })
      .catch((err: Error) => announce(err.message, "error"));
    t.value = "";
  }
});

let sideTimer: number | undefined;
// In the resume editor, Tab types a tab (used to line up dates). Esc then Tab, or Shift+Tab,
// moves focus as usual, so keyboard users are never stuck in the editor.
let escBeforeTab = false;
document.addEventListener("keydown", (e) => {
  const t = e.target as HTMLTextAreaElement;
  if (t.id !== "ed") return;
  if (e.key === "Escape") {
    escBeforeTab = true;
    return;
  }
  if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !escBeforeTab) {
    e.preventDefault();
    t.setRangeText("\t", t.selectionStart, t.selectionEnd, "end");
    t.dispatchEvent(new Event("input", { bubbles: true }));
  }
  escBeforeTab = false;
});

document.addEventListener("input", (e) => {
  const t = e.target as HTMLInputElement;
  if (t.getAttribute("aria-invalid") === "true" && t.value.trim() && t.closest("#appForm, #contactForm")) t.removeAttribute("aria-invalid");
  if ((t.id === "vLabel" || t.id === "hlLabel") && t.getAttribute("aria-invalid") === "true") clearNameError(t);
  if (t.id === "hlEd") {
    pref.set(HL_DRAFT, t.value);
    updateHeadlineSave(t.value);
    const len = [...t.value.trim()].length;
    const c = $("#hlCount");
    if (c) {
      c.textContent = `${len} of ${HEADLINE_MAX} characters`;
      c.classList.toggle("over", len > HEADLINE_MAX);
    }
    const side = $("#hlSide");
    if (side) side.innerHTML = checksCard(hlChecks(t.value.trim()), "Draft checks");
    return;
  }
  if (t.id === "cSearch") {
    S.cFilter = t.value;
    const pos = t.selectionStart;
    render("#cSearch");
    $<HTMLInputElement>("#cSearch")?.setSelectionRange(pos, pos);
    return;
  }
  if (t.id === "ed") {
    if (S.tidyUndo != null) {
      S.tidyUndo = null;
      $('[data-act="untidy"]')?.remove();
    }
    S.discarded = null;
    pref.set(DRAFT, t.value);
    updateResumeSave(t.value);
    window.clearTimeout(sideTimer);
    sideTimer = window.setTimeout(() => {
      const side = $("#liveSide");
      if (side) side.innerHTML = sideHtml(t.value);
      if (!pagesShown()) return;
      // Once a layout has worked, wait for the next one (a few milliseconds) and draw once, so the breaks don't flicker.
      if (!laidOut?.pages) drawDraft(t.value);
      void updatePages();
    }, 250);
  }
});

// Links such as #apps switch sections, and the browser's back button works.
window.addEventListener("hashchange", () => {
  const s = location.hash.replace("#", "") as Section;
  if (SECTIONS.includes(s) && s !== S.section) goTo(s);
});

// If the app is open in two windows, catch up with changes made in the other one when this one is
// used again. (If both change things at once, the server refuses the older save instead of losing work.)
window.addEventListener("focus", async () => {
  if (!opened.store || !(await opened.store.refresh())) return;
  const next = loadLibrary(opened.store);
  if (!next.error) {
    lib = next.library;
    render();
  }
});

render();
