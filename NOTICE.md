# Licensing notes

**Changes in this fork** (everything added or modified compared with
[context-dot-dev/slopsans](https://github.com/context-dot-dev/slopsans), including the `desktop/` app host,
the editor features and the agent server) are licensed under the **Mozilla Public License 2.0**. See [LICENSE](LICENSE).

**Original code.** The upstream repository does not publish a license for its source code
(see [context-dot-dev/slopsans#6](https://github.com/context-dot-dev/slopsans/issues/6)). The MPL-2.0 here covers
only this fork's own contributions. It does not grant rights to upstream's code beyond what the upstream owners allow.
If upstream adds a license, this file will be updated to match.

**Assets and components that keep their own licenses** (kept with every redistributed file, as the upstream README asks):

| Component | License file |
|---|---|
| Slop Sans font (Inter outlines) | [dist/OFL.txt](dist/OFL.txt) |
| DualDet model (EcoGPT attribution license) | [dist/EcoGPT-LICENSE.txt](dist/EcoGPT-LICENSE.txt) |
| Third-party notices | [dist/ThirdPartyNotices.txt](dist/ThirdPartyNotices.txt) |
| Geist Auto font (SIL OFL), with data from crate-ci/typos and SymSpell (MIT) | [dist/GeistAuto-OFL.txt](dist/GeistAuto-OFL.txt), [typos](dist/GeistAuto-typos-LICENSE.txt), [SymSpell](dist/GeistAuto-SymSpell-LICENSE.txt) |
| Microsoft WebView2 SDK libraries (Windows app) | [desktop/WebView2-LICENSE.txt](desktop/WebView2-LICENSE.txt), [desktop/WebView2-NOTICE.txt](desktop/WebView2-NOTICE.txt) |
| npm dependencies (TipTap, KaTeX, nspell, and others) | their own licenses in `node_modules` |
