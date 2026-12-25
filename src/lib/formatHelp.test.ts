import { describe, expect, it } from "vitest";
import { untabbedDateLines } from "./checks";
import { AI_INSTRUCTIONS, FORMAT_EXAMPLE } from "./formatHelp";
import { renderMarkdown } from "./markdown";

describe("the formatting example", () => {
  it("uses each mark the way the preview reads it", () => {
    const html = renderMarkdown(FORMAT_EXAMPLE);
    expect(html).toContain('<p class="name">Jordan Rivera</p>');
    expect(html).toContain('<p class="contact">');
    expect(html).toContain('<h3 class="sec">Experience</h3>');
    expect(html).toContain('<h4 class="co dated"><span>Brightline Payments</span> <span class="r">2019 - Present</span></h4>');
    expect(html).toContain('<div class="row"><span>Senior Product Manager</span><span class="r">2021 - Present</span></div>');
    expect(html).toContain("<strong>31%</strong>");
    expect(untabbedDateLines(FORMAT_EXAMPLE)).toEqual([]);
  });
});

describe("the instructions for an AI tool", () => {
  it("include the example with its Tabs", () => {
    expect(AI_INSTRUCTIONS).toContain(FORMAT_EXAMPLE);
    expect(FORMAT_EXAMPLE).toContain("\t2019 - Present");
  });
  it("ask for the wording to be kept, and for a code block", () => {
    expect(AI_INSTRUCTIONS).toContain("Only change the formatting.");
    expect(AI_INSTRUCTIONS).toContain("inside one code block");
  });
  it("end where the resume goes", () => {
    expect(AI_INSTRUCTIONS.endsWith("\nMy resume:\n")).toBe(true);
  });
});
