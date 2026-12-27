import { describe, expect, it } from "vitest";
import { resumeChecks } from "./checks";
import { defaultSettings, type Settings } from "./types";

const check = (md: string, settings: Partial<Settings>) => resumeChecks(md, { ...defaultSettings(), ...settings }).slice(1);

describe("words that start or end with a symbol", () => {
  const md = "# Pat Lee\n## Experience\n* 8 in C++, built .NET tools in C#\n* Moved a site to ASP.NET\n## Education\nB.A. in Math from École Montagné";

  it("finds them when they must be included", () => {
    for (const word of ["C++", "C#", ".NET", "ASP.NET", "B.A.", "École", "Montagné"]) expect(check(md, { mustInclude: [word] }), word).toEqual([{ level: "ok", text: `Includes "${word}".` }]);
  });
  it("still says when they are missing", () => {
    for (const word of ["F#", "M.B.A.", "Objective-C++"]) expect(check(md, { mustInclude: [word] })[0].level, word).toBe("fail");
  });
  it("finds them among the words to avoid", () => {
    expect(check(md, { toneWords: ["C++", "synergy"] })).toEqual([{ level: "warn", text: "Words to replace: c++." }]);
  });
  it("reads years of experience in them", () => {
    expect(check(md, { experienceClaims: [{ area: "C++", years: 9 }] })[0].text).toContain("8 in C++ (yours: 9)");
  });
  it("doesn't find a word inside a longer one", () => {
    expect(check("Led the scale-up of Javascript", { mustInclude: ["Java"] })[0].level).toBe("fail");
    expect(check("Cafés", { mustInclude: ["Caf"] })[0].level).toBe("fail");
    expect(check("Misled nobody", { toneWords: ["led"] })[0].level).toBe("ok");
  });
});
