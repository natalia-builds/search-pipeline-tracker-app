// Reads and writes the "Words to avoid" box in Settings: words separated by commas or new lines, and
// lines such as "responsible for: use led or built", where the text after the colon is the person's own advice.
import type { WordAdvice } from "./types";

// The first colon ends the words, unless it sits between two digits, as in "24:7".
const COLON = /(?<!\d):|:(?!\d)/;
// Stands in for a colon inside quotes, so a word such as "re: line" stays whole. Never saved.
const QUOTED = "\uE000";

export function readAvoidWords(text: string): { words: string[]; advice: WordAdvice[]; /** Lines with advice but no word before it. */ missingWord: string[] } {
  // By lower-case word, because the checks ignore case.
  const found = new Map<string, WordAdvice>();
  const missingWord: string[] = [];
  for (const line of text.split("\n").map((l) => l.trim())) {
    const masked = line.replace(/"[^"]*"/g, (q) => q.replaceAll(":", QUOTED));
    const at = masked.search(COLON);
    const words = (at < 0 ? masked : masked.slice(0, at))
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean)
      .map((w) => (w.includes(QUOTED) ? w.replace(/^"(.*)"$/, "$1").replaceAll(QUOTED, ":") : w));
    const advice = at < 0 ? "" : line.slice(at + 1).trim();
    if (advice && !words.length) missingWord.push(line);
    for (const word of words) {
      const seen = found.get(word.toLowerCase());
      if (!seen) found.set(word.toLowerCase(), { word, advice });
      else seen.advice ||= advice;
    }
  }
  const all = [...found.values()];
  return { words: all.map((w) => w.word), advice: all.filter((w) => w.advice), missingWord };
}

/** Neighboring words with the same advice, or with none, share a line. A word with a colon of its own goes in quotes. */
export function formatAvoidWords(words: string[], advice: WordAdvice[]): string {
  const lines: { words: string[]; advice: string }[] = [];
  for (const word of words) {
    const own = advice.find((a) => a.word === word)?.advice ?? "";
    const last = lines.at(-1);
    if (last && last.advice === own) last.words.push(word);
    else lines.push({ words: [word], advice: own });
  }
  return lines.map((l) => l.words.map((w) => (COLON.test(w) ? `"${w}"` : w)).join(", ") + (l.advice ? `: ${l.advice}` : "")).join("\n");
}
