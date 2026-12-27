# Decision: whether people can create their own resume checks

- **Status:** Decided
- **Date:** 2026-12-26
- **Issue:** [#120](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/120)

## Question

A person can fill in or switch off five kinds of resume check in Settings: must include, years of experience, team sizes, words to avoid, and em and en dashes. They can't add a kind of their own. Whether to allow that changes the saved data and the Settings screen, so it needed deciding before building.

## Options compared

The sizes are estimates, in build sessions.

1. **A list of rules the person writes,** each with a kind, a text or number, a message and a level. The most flexible. About four sessions or more: a new saved format with older data moved into it, an editor for adding, changing, reordering and removing rules by keyboard and screen reader, and tests for each kind.
2. **Keep the five kinds, and let each be renamed, switched on or off, and given a level.** About one or two sessions and a few new saved fields. It adds no new check, and leaving a field blank already switches most of them off.
3. **A few more ready-made checks,** as ordinary Settings fields that are off until filled in. About one session for each check, with one or two new saved fields and the form controls the app already has. A person still can't invent a new kind.
4. **Not now.** No cost. The gaps below stay.

## What was checked

On 2026-12-26, on macOS, by running the app's checks on made-up text and reading their code.

| Example from the issue | Result today |
| --- | --- |
| Never say "responsible for" | Works: Words to avoid accepts phrases. It can't show the person's own message. |
| Must mention a certification | Works for a named one, such as "PMP", under Must include. It can't accept any one of several. |
| At most 6 bullets for each job | Not possible. |

The same run found that Must include reports "C++", "C#", ".NET" and "B.A." as missing when they are there. That is a bug, not part of this decision: [#163](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/163).

**Not checked:** what people other than the maintainer want from the checks.

## Decision

**Add a few more ready-made checks (option 3).** Two of the three examples mostly work already, and the gaps fit in ordinary fields, so a rule editor would cost several times more for little that is needed now.

- **First:** the most bullets under one job ([#164](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/164)), and a person's own advice beside a word to avoid ([#165](https://github.com/natalia-builds/search-pipeline-tracker-app/issues/165)). The maintainer chose these as the two they would use.
- **Not planned:** "at least one of these words", and a limit on the words in the whole resume.
- **Free-form patterns (regular expressions) are not offered.** They are hard to explain and easy to get wrong, and a wrong pattern gives a wrong answer without saying so.

## Consequences

- Both checks are off for everyone until filled in, so nothing personal is built in.
- The saved data gains fields, so `SCHEMA_VERSION` goes up. Older data and backups must still load. A backup made after the change won't load in an older version of the app, which says so.
- If both ship in one release, the version of the saved data needs to go up only once.
- Each new check adds a field to a Settings form that is already long. A third or fourth is a reason to look at this decision again.
- A list of rules can still be added later. It would have to take over the fields added here.
