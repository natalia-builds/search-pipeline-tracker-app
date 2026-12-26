# Formatting your resume

The resume editor uses a few simple marks to know what's a heading, a bullet, or a date. This keeps your resume as plain text, which is what makes the PDF readable by applicant tracking systems.

## Getting your resume in

**With an AI tool** (on `main`, not yet in a release): under **Show formatting help**, choose **Copy instructions for an AI tool**. It copies the formatting rules, an example, and a request to change only the formatting. Paste them into the AI tool you use and add your resume at the end. Copy its answer into the editor and check it against your original. If a date isn't on the right, choose **Tidy pasted text**. Your resume goes to that AI tool under its terms. The tracker itself sends nothing.

**If your resume is in Google Docs,** choose **File → Download → Markdown (.md)**, open the downloaded file in a text editor, and paste everything into the tracker. Headings come across if your resume uses Google Docs heading styles. The tracker removes the extra backslashes that Google Docs adds. If your dates don't line up on the right, choose **Tidy pasted text**.

**If your resume is in Word or a PDF,** paste it in, then add the marks below, or use an AI tool as above. Adding the marks usually takes a few minutes, and you only do it once. Then choose **Tidy pasted text** under the editor's hint: it turns bullets such as • into *, joins bullet lines the PDF split, and puts a Tab before dates. **Undo tidy** puts the text back.

## The marks

| To get | Type |
| --- | --- |
| Your name at the top | `# ` then your name, on the first line |
| A section heading, such as Experience | `## ` then the heading |
| A company or school name | `### ` then the name |
| Two roles at one company | One `###` line for the company, with a Tab and your years there if you like. Then each job title, a Tab and its dates, with its bullets under it. |
| A bullet point | `* ` then the text |
| **Bold** text, such as a key number | `**` on both sides: `**31%**` |
| *Italic* text, such as a publication title | `*` or `_` on both sides: `*Nature*`; three asterisks for bold italic: `***both***` |
| Dates lined up on the right | Press **Tab** between the job title and the dates. The title is shown in bold. |
| Your contact details, in smaller gray text | Put them on the line right after your name |

In the editor, the Tab key types a tab. To move on to the next field, press Esc and then Tab, or press Shift+Tab to go back. The same help, with this example, is beside the editor, under **Show formatting help** (below the editor on a narrow window). The example can also be downloaded there as a PDF.

Here's a short example. The space before each date is a Tab.

```
# Jordan Rivera
jordan.rivera@example.com | 555.010.0199 | Springfield

## Experience
### Brightline Payments	2019 - Present
Senior Product Manager	2021 - Present
* Led an invoicing redesign that cut time to first payment by **31%**
* Managed 4 direct reports across product and design
Product Manager	2019 - 2021
* Launched instant payouts, now **18%** of payment volume

## Education
State University	B.A. Economics
```
