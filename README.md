> **This is a fork** of [context-dot-dev/slopsans](https://github.com/context-dot-dev/slopsans) with a Notion-style editor, local autofill, a grammar and plain-language proofreader, LaTeX, a Windows desktop app and an MCP server so AI agents can edit your drafts. See [NOTICE.md](NOTICE.md) for licensing.
> Changes here are under the [MPL-2.0](LICENSE). Download `SlopSans-Setup-*.exe` (installer) or the `SlopSans-windows-*.zip` (portable) from the [Releases](../../releases) page. Windows may show an unknown-publisher warning because the app isn't code-signed yet. To cut a release, add a `## <version>` section to `CHANGELOG.md`, bump `version` in `playground/package.json`, and push to `main`. The release workflow builds the web zip, Windows portable zip and installer.

# [![Slop Sans by Context.dev — a pen draws a red squiggle across an open book](docs/assets/slop-sans.png)](https://slopsans.vercel.app/)

<p align="center">
  <strong>A local-first writing editor for people who care how their words sound.</strong><br>
  Autofill, grammar and plain-language review, LaTeX, and the Slop Sans font that underlines AI clichés.
</p>

<p align="center">
  <a href="https://slopsans.vercel.app/"><strong>Open editor</strong></a> ·
  <a href="docs/WRITING.md">Writing guide</a> ·
  <a href="playground/TEX.md">LaTeX guide</a> ·
  <a href="https://slopsans.vercel.app/film/">Watch Spare Key (1:14)</a> ·
  <a href="#install">Install</a> ·
  <a href="#benchmarks">Benchmarks</a> ·
  <a href="DESIGN.md">How it works</a>
</p>

<p align="center">
  <a href="https://link.context.dev/linkedingh"><picture><source media="(max-width: 500px)" srcset="https://shieldcn.dev/badge/Follow_us_on_LinkedIn-0A66C2.svg?size=xs&amp;fontSize=9.25&amp;font=roboto&amp;padX=3&amp;iconSize=9&amp;gap=2&amp;logoColor=fff&amp;logo=ri:FaLinkedin"><img alt="Follow us on LinkedIn" src="https://shieldcn.dev/badge/Follow_us_on_LinkedIn-0A66C2.svg?size=xs&amp;logoColor=fff&amp;logo=ri:FaLinkedin"></picture></a>
  <a href="https://link.context.dev/xgh"><picture><source media="(max-width: 500px)" srcset="https://shieldcn.dev/badge/Follow_us_on_X-000000.svg?size=xs&amp;fontSize=9.25&amp;font=roboto&amp;padX=3&amp;iconSize=9&amp;gap=2&amp;logoColor=fff&amp;logo=x"><img alt="Follow us on X" src="https://shieldcn.dev/badge/Follow_us_on_X-000000.svg?size=xs&amp;logoColor=fff&amp;logo=x"></picture></a>
  <a href="https://link.context.dev/contextgh"><picture><source media="(max-width: 500px)" srcset="https://shieldcn.dev/badge/Visit_Context.dev-2563EB.svg?size=xs&amp;fontSize=9.25&amp;font=roboto&amp;padX=3&amp;iconSize=9&amp;gap=2&amp;logoColor=fff&amp;logo=data:image/svg%2Bxml;base64%2CPHN2ZyB2aWV3Qm94PSIwIDAgNzcyLjMyIDUzMS4yIj48cGF0aCBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGQ9Ik0yODcuNTYsMEg3NDUuMjZBMjcuMDYsMjcuMDYsMCwwLDEsNzcyLjMyLDI3LjA2VjQ4NC43N0EyNy4wNiwyNy4wNiwwLDAsMSw3NDUuMjYsNTExLjgzSDI4NC41MUEyNC4wMSwyNC4wMSwwLDAsMSwyNjAuNSw0ODcuODJWMjcuMDZBMjcuMDYsMjcuMDYsMCwwLDEsMjg3LjU2LDBaTTI2MC41LDM1OC4yOGExNTMuNTUsMTUzLjU1LDAsMSwwLDMwNy4xLDBhMTUzLjU1LDE1My41NSwwLDEsMCwtMzA3LjEsMFoiLz48Y2lyY2xlIGN4PSIxNTMuNTUiIGN5PSIzNzcuNjQiIHI9IjE1My41NSIvPjwvc3ZnPg%3D%3D"><img alt="Visit Context.dev" src="https://shieldcn.dev/badge/Visit_Context.dev-2563EB.svg?size=xs&amp;logoColor=fff&amp;logo=data:image/svg%2Bxml;base64%2CPHN2ZyB2aWV3Qm94PSIwIDAgNzcyLjMyIDUzMS4yIj48cGF0aCBmaWxsLXJ1bGU9ImV2ZW5vZGQiIGQ9Ik0yODcuNTYsMEg3NDUuMjZBMjcuMDYsMjcuMDYsMCwwLDEsNzcyLjMyLDI3LjA2VjQ4NC43N0EyNy4wNiwyNy4wNiwwLDAsMSw3NDUuMjYsNTExLjgzSDI4NC41MUEyNC4wMSwyNC4wMSwwLDAsMSwyNjAuNSw0ODcuODJWMjcuMDZBMjcuMDYsMjcuMDYsMCwwLDEsMjg3LjU2LDBaTTI2MC41LDM1OC4yOGExNTMuNTUsMTUzLjU1LDAsMSwwLDMwNy4xLDBhMTUzLjU1LDE1My41NSwwLDEsMCwtMzA3LjEsMFoiLz48Y2lyY2xlIGN4PSIxNTMuNTUiIGN5PSIzNzcuNjQiIHI9IjE1My41NSIvPjwvc3ZnPg%3D%3D"></picture></a>
</p>

[![Typing “Let that sink in” triggers a red squiggle. Extending it to “Let that sink into the sand” clears the line.](docs/assets/demo.gif)](https://slopsans.vercel.app/)

Type **Let that sink in**. Now add **to the sand** directly after the last letter. The underline disappears as soon as “in” becomes “into.”

The font does this with OpenType contextual alternates. The editor saves drafts in this browser, counts words and checks the first 160 words of drafts of at least 45 words. Your text stays in the browser. Open **Examples** for seven editable drafts, including a theorem paper and math notes, or use **Drafts** to import Markdown, plain text or LaTeX. **Export** downloads a copy or opens the print dialog for PDF. The [offline editor](dist/index.html) also has optional passage scorers distilled from [DualDet-v3-9B](https://huggingface.co/ecogpt/dualdet-v3-9b) by [EcoGPT](https://ecogpt.com).

## What this fork adds

Slop Sans is a writing app for essays, papers and problem sets. It runs in the browser or as a Windows desktop app, and the editor stores drafts on your device.

### Autofill

Pause after a few words and grey ghost text appears at the caret. Press `Tab` to accept it, keep typing to ignore it, or press `Esc` to dismiss it. Suggestions learn from drafts already on your device and from the built-in examples, and candidates on the Slop Sans cliché list are skipped. Turn autofill off with **Turn off autofill** in the command palette.

### Grammar and plain language

The lightbulb in the footer shows how many writing issues the open draft contains. Press `F8` or click the lightbulb to open a plain-language review card. It explains the issue and offers a replacement, **Ignore**, **Next issue** and **Fix all grammar**. The checker covers subject–verb agreement, `a` / `an`, `then` / `than`, contractions, repeated words, spacing, wordy phrases and AI clichés. Spelling stays separate on `F7`.

The full guide is in [docs/WRITING.md](docs/WRITING.md).

### LaTeX

In a normal draft, write `$x^2$` inline or `$$…$$` for a display equation. Click an equation to edit it, or use the equation editor's one-tap palette for fractions, roots, powers, integrals, Greek letters, relations and sets. New LaTeX drafts start from Article, Math homework, AMS paper, Thesis or Slides templates, with a math scratchpad and **Paste LaTeX** close by. The LaTeX workspace has a draggable source/preview split, local PDF compilation, references, project files and TeX export. See [playground/TEX.md](playground/TEX.md).

### Long writing sessions

Focus view, typewriter scrolling, block selection, version history, a word goal and a writing timer. Import Markdown, text, `.tex` and `.bib` project files; export Markdown, Word, HTML, TeX source, a LaTeX project zip, plain text or a PDF through print. Drafts can be grouped and pinned, and the command palette reaches every action.

The Windows app adds a local MCP server so Claude Code, Codex, ChatGPT and other MCP clients can read and edit drafts. It is opt-in, listens only on `127.0.0.1`, and requires the private token shown in the **AI agents** dialog.

### Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Accept autofill | `Tab` when the grey suggestion is visible |
| Dismiss autofill or the review card | `Esc` |
| Review grammar and plain language | `F8` |
| Review spelling | `F7` |
| Command palette | `/` at the start of a line, or `Ctrl`/`Cmd` + `/` |
| Save | `Ctrl`/`Cmd` + `S` |
| Open a file (desktop app) | `Ctrl`/`Cmd` + `O` |
| Insert a link | `Ctrl`/`Cmd` + `K` |
| Undo / redo | `Ctrl`/`Cmd` + `Z` / `Shift` + `Ctrl`/`Cmd` + `Z` |


## Install

**Windows app**: download `SlopSans-Setup-*.exe` for the installer or `SlopSans-windows-*.zip` for the portable build from the [Releases](../../releases) page. The app keeps drafts on your computer and includes the local MCP server. Windows may show an unknown-publisher warning because the app is not code-signed yet.

**In the browser**: open the [editor](https://slopsans.vercel.app/) or run it locally (below). Drafts are stored in this browser.

**The font by itself**: download [SlopSans.ttf](https://slopsans.vercel.app/SlopSans.ttf), open it, and choose **Install**. Select a draft in an editor that supports contextual alternates and switch its font to Slop Sans. Switch back to your usual typeface when you're done.

**On the web**, put [SlopSans.woff2](dist/SlopSans.woff2) beside your stylesheet.

```css
@font-face {
  font-family: "Slop Sans";
  src: url("./SlopSans.woff2") format("woff2");
}

.draft {
  font-family: "Slop Sans", sans-serif;
  font-feature-settings: "calt" 1;
  letter-spacing: normal;
  line-height: 1.5;
}
```

Chrome on macOS is the tested reference. Some apps disable contextual alternates, split phrases at line breaks, or display the underline in monochrome.

## Run locally

For the Next.js editor, run these commands from the repository root with Node.js 24.

```sh
cd playground
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The app copies the font, film, captions and benchmark report at startup. Run `npm run build` for a static site in `playground/out/`. Run `npm test` for the writing rules and autofill tests.

For the full offline editor, open `dist/index.html` in Chrome after cloning the repository. Choose **Tech** to try a longer sample. The optional MiniLM model loads only when selected.

The release workflow in `.github/workflows/release.yml` builds the static web app, the Windows portable zip and the installer. It runs when `playground/package.json` changes on `main`, and uses the matching `CHANGELOG.md` section for the release notes.

## Benchmarks

[![AI passages caught at a 1% human false alarm limit. Slop Sans and EcoGPT scored 62.8% and 61.0% across six development sources, and 91.3% and 33.8% on the filtered HAPE reserve.](docs/assets/benchmark.svg)](https://slopsans.vercel.app/benchmarks/)

We tested 432 distinct synthetic English sentences. We used one of the two sets to develop the phrase rules, so these counts measure regression coverage.

| What the font did | Count |
| --- | ---: |
| Underlined the entire target phrase | 165 of 215 |
| Underlined only part of the target | 12 of 215 |
| Missed the target entirely | 38 of 215 |
| Flagged a control sentence | 2 of 217 |

A full match can include extra words. On the separate 100-target set, full matches stayed at 55 with two false alarms on 100 controls. The [evaluation report](https://slopsans.vercel.app/benchmarks/) includes individual examples.

The **passage scorer** checks longer drafts. We measured the share of machine-written passages caught while allowing each model to flag at most 1% of human passages. We set thresholds separately for each row and model.

| Passages | Slop Sans | EcoGPT |
| --- | ---: | ---: |
| Six sources used for selection, 1,850 pairs | 62.8% | 61.0% |
| HAPE reserve after overlap filtering, 485 pairs | 91.3% | 33.8% |

With exactly 17 human flags each on the six sources, Slop Sans caught 1,127 passages and EcoGPT caught 1,129. With three each on the reserve, Slop Sans caught 426 and EcoGPT caught 164. The reserve tests new documents from a familiar corpus. The editor uses a fixed threshold that flagged 47 of 1,850 human passages across the six sources. Neither a score nor an underline establishes authorship.

[Training and evaluation methods](DESIGN.md) · [Benchmark results](eval/ranking.json) · [Film download](dist/Spare-Key.mp4) · [English captions](dist/Spare-Key.vtt)

## Credits

Slop Sans uses [Inter](https://github.com/rsms/inter) outlines under the [SIL Open Font License](dist/OFL.txt). Keep the [EcoGPT attribution license](dist/EcoGPT-LICENSE.txt) and [third-party notices](dist/ThirdPartyNotices.txt) with redistributed files. The film uses a fictional example and synthetic narration.
