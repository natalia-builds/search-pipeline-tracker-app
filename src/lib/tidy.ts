import { DATE, RANGE_AT_END } from "./checks";

// Cleans up text pasted from a PDF: turns bullet symbols into "* ", joins a
// bullet's wrapped lines when the next line clearly continues it, and puts a
// Tab before a date range at the end of a line. Safe to run twice.

// A bullet symbol must be followed by a space or Tab, so a line that only starts with a dash stays as it is.
const SYMBOL_BULLET = /^\s*[•◦▪▫●○■□‣⁃–·]\s+/;
const MARKDOWN_BULLET = /^\s*[*-]\s/;
const HEADING = /^\s*#{1,2}\s/;
const DATES_AT_END = new RegExp(`\\s+(${DATE}\\s*(?:-|–|—|to)\\s*${DATE}\\s*)$`, "i");
const CONTINUES = /^\s*[\p{Ll}\p{N}%().,;:]/u;

export function tidyPasted(text: string): { text: string; bullets: number; joined: number; tabs: number } {
  const out: string[] = [];
  let bullets = 0;
  let joined = 0;
  let tabs = 0;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    let line = raw;
    const symbol = SYMBOL_BULLET.exec(line);
    if (symbol) {
      line = line.replace(SYMBOL_BULLET, "* ");
      bullets++;
    }
    const isBullet = MARKDOWN_BULLET.test(line);
    if (!line.includes("\t") && !isBullet && !HEADING.test(line) && RANGE_AT_END.test(line)) {
      line = line.replace(DATES_AT_END, "\t$1");
      tabs++;
    }
    const prev = out[out.length - 1];
    const prevIsBullet = prev !== undefined && MARKDOWN_BULLET.test(prev);
    if (
      prevIsBullet &&
      line.trim() !== "" &&
      !line.trimStart().startsWith("#") &&
      !isBullet &&
      !line.includes("\t") &&
      (CONTINUES.test(line) || /[-,]$/.test(prev.trimEnd()))
    ) {
      const base = prev.trimEnd();
      out[out.length - 1] = /\p{L}-$/u.test(base) ? base + line.trimStart() : base + " " + line.trim();
      joined++;
    } else {
      out.push(line);
    }
  }
  return { text: out.join("\n"), bullets, joined, tabs };
}
