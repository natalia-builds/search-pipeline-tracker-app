import { describe, expect, it } from "vitest";
import { formatAvoidWords, readAvoidWords } from "./avoidWords";
import { headlineChecks, resumeChecks } from "./checks";
import { exportBackup, normalize, parseBackup } from "./storage";
import { defaultSettings, emptyLibrary, type Settings } from "./types";

const settings = (typed: string): Settings => {
  const { words, advice } = readAvoidWords(typed);
  return { ...defaultSettings(), toneWords: words, toneAdvice: advice };
};
const check = (md: string, typed: string) => resumeChecks(md, settings(typed)).slice(1);

describe("reading the words to avoid", () => {
  it("reads a list written with commas as before", () => {
    expect(readAvoidWords("excited, thrilled,\n synergy , excited,")).toEqual({ words: ["excited", "thrilled", "synergy"], advice: [], missingWord: [] });
    expect(readAvoidWords("  \n ")).toEqual({ words: [], advice: [], missingWord: [] });
  });
  it("takes what follows the colon as advice, for every word before it", () => {
    expect(readAvoidWords("responsible for: use led, built or ran\nexcited, thrilled:say what you did: be exact\nguru:")).toEqual({
      words: ["responsible for", "excited", "thrilled", "guru"],
      advice: [
        { word: "responsible for", advice: "use led, built or ran" },
        { word: "excited", advice: "say what you did: be exact" },
        { word: "thrilled", advice: "say what you did: be exact" },
      ],
      missingWord: [],
    });
  });
  it("leaves a colon between two digits in the word", () => {
    expect(readAvoidWords("24:7, 10:1: write it out")).toMatchObject({ words: ["24:7", "10:1"], advice: [{ word: "24:7", advice: "write it out" }, { word: "10:1", advice: "write it out" }] });
  });
  it("keeps the first advice when a word is listed twice", () => {
    expect(readAvoidWords("Guru\nguru: say expert\nguru: say lead")).toEqual({ words: ["Guru"], advice: [{ word: "Guru", advice: "say expert" }], missingWord: [] });
  });
  it("puts a word that has a colon of its own in quotes, and reads it back whole", () => {
    const typed = 'synergy, "re: line", "Note:", guru';
    expect(formatAvoidWords(["synergy", "re: line", "Note:", "guru"], [])).toBe(typed);
    expect(readAvoidWords(typed)).toEqual({ words: ["synergy", "re: line", "Note:", "guru"], advice: [], missingWord: [] });
    expect(readAvoidWords('"re: line", "guru": say "re: line" in full')).toMatchObject({ words: ["re: line", '"guru"'], advice: [{ advice: 'say "re: line" in full' }, { word: '"guru"' }] });
  });
  it("reports advice with no word", () => {
    expect(readAvoidWords(": use led\nsynergy").missingWord).toEqual([": use led"]);
  });
  it("writes back what it read", () => {
    for (const typed of ["excited, thrilled, synergy", "responsible for: use led, built or ran\nexcited, thrilled: say what you did\nsynergy, 24:7", ""]) {
      const { words, advice } = readAvoidWords(typed);
      expect(formatAvoidWords(words, advice)).toBe(typed);
    }
  });
});

describe("advice in the checks", () => {
  const typed = "responsible\nresponsible for: use led or built\nexcited: Say what you did!\nsynergy, guru";
  it("gives each word with advice its own line, and keeps the rest together", () => {
    expect(check("Guru, excited, Responsible for synergy. Responsible for more.", typed)).toEqual([
      { level: "warn", text: 'Replace "excited": Say what you did!' },
      { level: "warn", text: 'Replace "responsible for": use led or built.' },
      { level: "warn", text: "Words to replace: guru, synergy." },
    ]);
  });
  it("shows only the advice when no other word is found", () => {
    expect(check("Excited", typed)).toEqual([{ level: "warn", text: 'Replace "excited": Say what you did!' }]);
  });
  it("passes once when none is found, and says nothing with an empty list", () => {
    expect(check("Built things", typed)).toEqual([{ level: "ok", text: "None of your words to avoid." }]);
    expect(check("Excited", "")).toEqual([]);
  });
  it("works on the headline too, which stays quiet when none is found", () => {
    expect(headlineChecks("Excited guru", settings(typed), null).slice(1).map((c) => c.text)).toEqual(['Reconsider "excited": Say what you did!', "Words to reconsider: guru."]);
    expect(headlineChecks("Engineer", settings(typed), null)).toHaveLength(1);
  });
});

describe("saving the advice", () => {
  it("keeps it in a backup", () => {
    const lib = emptyLibrary();
    lib.settings = settings("responsible for: use led or built\nsynergy");
    expect(parseBackup(exportBackup(lib)).settings).toEqual(lib.settings);
  });
  it("loads data from 1.2.0 with its words and no advice", () => {
    expect(normalize({ schema: 1, settings: { toneWords: ["synergy", "guru"] } }).settings).toMatchObject({ toneWords: ["synergy", "guru"], toneAdvice: [] });
  });
  it("drops advice that isn't complete", () => {
    const toneAdvice = [{ word: "guru", advice: "say\nexpert " }, { word: "", advice: "x" }, { word: "synergy" }, "junk"];
    expect(normalize({ settings: { toneWords: ["guru"], toneAdvice } }).settings.toneAdvice).toEqual([{ word: "guru", advice: "say expert" }]);
  });
});
