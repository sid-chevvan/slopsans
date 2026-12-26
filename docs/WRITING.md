# Autofill, grammar and plain-language review

Slop Sans includes a local writing assistant for text drafts. It runs in the browser and in the Windows app. These writing tools do not send your draft to a server.

## Autofill

Pause after a few words and a grey suggestion appears at the caret. The suggestion learns from the drafts already on your device and from the built-in examples.

| Action | What happens |
| --- | --- |
| `Tab` | Accept the suggestion. The next suggestion can appear immediately. |
| Keep typing | The suggestion disappears and your text is unchanged. |
| `Esc` | Reject the suggestion. |
| Click away, scroll, or leave the editor | The suggestion disappears. |

Suggestions are skipped when they appear on the Slop Sans cliché list. The model also refuses to finish a word with a known cliché. Turn autofill on or off with the command palette: open `/` at the start of a line, or press `Ctrl`/`Cmd` + `/`, then choose **Turn off autofill** or **Turn on autofill**.

Autofill is off on touch-first devices and is not shown in LaTeX source mode. It only suggests at the end of a text block, after at least two characters, and it stops at a completed sentence.

## Grammar and plain-language review

The lightbulb in the footer shows how many writing issues the open text draft contains. Press `F8` or click the lightbulb to open the review card.

The card explains the issue in plain language and offers:

- a replacement, such as **He doesn’t** for **He dont**;
- **Ignore**, which hides the issue until the draft is reloaded;
- **Next issue**, which jumps to the next underline;
- **Fix all grammar**, which applies every grammar correction in one undoable step.

The checker covers common student-writing problems:

- subject–verb agreement, including “he don’t”, “they was” and “I has”;
- `a` / `an`, including vowel sounds such as “an hour”, “a university” and “an honest answer”;
- `then` / `than` and common contractions;
- repeated words, missing apostrophes and spacing around punctuation;
- wordy phrases and plain-language alternatives;
- AI clichés and stock phrases.

Grammar and style issues are underlined in the draft. Spelling is separate: press `F7` or use the spelling chip in the footer.

To turn the proofreader off, open the command palette and choose **Plain-language check**.

## Privacy

Autofill and grammar review use files and drafts stored on your device. They do not call a remote model. The desktop app can expose a local MCP server to AI agents, but that server is opt-in, listens on `127.0.0.1` only, and requires the private token shown in the app's **AI agents** dialog.

## For contributors

The rules live in `playground/app/writing-rules.mjs`. Each rule returns an issue with a source range, a category, a short explanation and one or more replacements. `findIssues` combines those rules with the cliché matcher from `playground/app/slop.mjs` and removes overlapping issues.

Autofill lives in `playground/app/autofill.mjs` and `playground/app/Autofill.js`. The model is a small, private n-gram completion model; `complete` ranks candidates and removes clichés before a suggestion is shown.

Run the writing tests from `playground/`:

```sh
npm test
```

The tests cover grammar precision, ghost-text dismissal, anti-slop ranking and paragraph extraction. Add a test for every new rule or ranking change.
