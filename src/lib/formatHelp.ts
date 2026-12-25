// The example in the formatting help, and the instructions people can paste into an AI tool of their
// choice to put a resume into this format. The app itself sends nothing anywhere.
export const FORMAT_EXAMPLE = `# Jordan Rivera
jordan.rivera@example.com | 555.010.0199 | Springfield

## Experience
### Brightline Payments\t2019 - Present
Senior Product Manager\t2021 - Present
* Led an invoicing redesign that cut time to first payment by **31%**
* Managed 4 direct reports across product and design
Product Manager\t2019 - 2021
* Launched instant payouts, now **18%** of payment volume

## Education
State University\tB.A. Economics`;

/** Ends where the person pastes their resume. The answer is asked for in a code block, because AI tools show # and * as finished formatting otherwise, and copying that loses the marks. */
export const AI_INSTRUCTIONS = `Put my resume into the plain-text format described below. Only change the formatting. Keep my wording, facts, numbers and dates exactly as they are, keep everything in the same order, and don't add, remove, shorten or improve anything.

Rules:
- First line: "# " and then my name.
- Second line: my contact details, all on one line, separated by " | ".
- Section headings, such as Experience or Education: "## " and then the heading.
- Company names: "### " and then the name. If the company has its own dates, put a Tab and then the dates after the name. Several jobs at one company go under one company line.
- Job titles: on their own line with no mark in front, then a Tab, then the dates.
- Schools: on their own line with no mark in front, then a Tab, then the degree or dates.
- Bullet points: "* " and then the text, each one on a single line. Join lines that were split when the text was copied. Don't nest bullets.
- Other text, such as a summary or a list of skills: a plain line with no mark in front.
- Bold: "**" on both sides. Use it only for key numbers in bullet points, such as **31%**.
- Italics: "*" on both sides. Use it only where my resume already has italics.
- The Tab must be a real Tab character, not spaces, and there is only one on a line.
- Don't use tables, columns, links, horizontal lines or any other formatting.

Example:
${FORMAT_EXAMPLE}

Answer with the formatted resume only, inside one code block, so that the marks and Tabs are kept when I copy it.

My resume:
`;
