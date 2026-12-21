import { describe, expect, it } from "vitest";
import { tidyPasted } from "./tidy";

const pasted = [
  "Jordan Rivera",
  "jordan.rivera@example.com | 555.010.0199 | Springfield",
  "SUMMARY",
  "Software engineer with 10+ years in distributed systems, focused on reliability and observability for",
  "high-throughput backend services.",
  "EXPERIENCE",
  "Meridian Cloud 2021 - Present",
  "Senior Software Engineer, Platform 2023 - Present",
  "• Redesigned the event-processing pipeline (Go, Kafka), cutting p99 latency from 2.4s to 380ms at 45,000 events per",
  "second",
  "• Introduced service-level objectives and error-",
  "budget alerts, raising availability of the payments API from 99.9% to",
  "99.99%",
  "• Tech lead for the platform team, with 5 direct reports",
  "Software Engineer II 2021 - 2023",
  "• Built the internal deploy tool",
  "Lattice Data",
  "Software Engineer 2018 - 2021",
  "◦ Mentored 3 junior engineers",
  "EDUCATION",
  "State University B.S. Computer Science",
  "– Dean's list",
  "AWS Certified Solutions Architect, Associate 2022",
].join("\n");
const tidied = [
  "Jordan Rivera",
  "jordan.rivera@example.com | 555.010.0199 | Springfield",
  "SUMMARY",
  "Software engineer with 10+ years in distributed systems, focused on reliability and observability for",
  "high-throughput backend services.",
  "EXPERIENCE",
  "Meridian Cloud\t2021 - Present",
  "Senior Software Engineer, Platform\t2023 - Present",
  "* Redesigned the event-processing pipeline (Go, Kafka), cutting p99 latency from 2.4s to 380ms at 45,000 events per second",
  "* Introduced service-level objectives and error-budget alerts, raising availability of the payments API from 99.9% to 99.99%",
  "* Tech lead for the platform team, with 5 direct reports",
  "Software Engineer II\t2021 - 2023",
  "* Built the internal deploy tool",
  "Lattice Data",
  "Software Engineer\t2018 - 2021",
  "* Mentored 3 junior engineers",
  "EDUCATION",
  "State University B.S. Computer Science",
  "* Dean's list",
  "AWS Certified Solutions Architect, Associate 2022",
].join("\n");
   
describe("tidyPasted", () => {
  it("tidies the PDF-style paste and counts the changes", () => {
    expect(tidyPasted(pasted)).toEqual({ text: tidied, bullets: 6, joined: 3, tabs: 4 });
  });
  it("is safe to run twice", () => {
    expect(tidyPasted(tidied)).toEqual({ text: tidied, bullets: 0, joined: 0, tabs: 0 });
  });
  it("leaves blank lines, headings, Tab lines and existing bullets alone", () => {
    const same = ["# Name 2020 - Present", "## Role 2019 - 2021", "", "Role\t2020 - 2021", "* Did a thing", "- Did another"].join("\n");
    expect(tidyPasted(same)).toEqual({ text: same, bullets: 0, joined: 0, tabs: 0 });
  });
  it("does not join a line that starts with a capital", () => {
    const t = "* Led the move to\nKubernetes, cutting cost";
    expect(tidyPasted(t).text).toBe(t);
  });
  it("joins when the bullet above ends in a comma", () => {
    expect(tidyPasted("* Led the move,\nKubernetes next").text).toBe("* Led the move, Kubernetes next");
  });
  it("handles Windows line endings", () => {
    expect(tidyPasted("* a\r\nb").text).toBe("* a b");
    expect(tidyPasted("• a\r\nb").text).toBe("* a b");
  });
  it("turns every planned bullet symbol into a bullet, when a space or Tab follows it", () => {
    for (const symbol of ["•", "◦", "▪", "▫", "●", "○", "■", "□", "‣", "⁃", "–", "·"]) {
      expect(tidyPasted(`${symbol} Led a launch`), symbol).toEqual({ text: "* Led a launch", bullets: 1, joined: 0, tabs: 0 });
      expect(tidyPasted(`${symbol}\tLed a launch`).text, symbol).toBe("* Led a launch");
    }
    expect(tidyPasted("–2019 note").text).toBe("–2019 note");
  });
});
