# Notes for AI agents

## Releases

- Every release needs a `CHANGELOG.md` entry. Add a `## <version>` section (for example `## 0.0.3`) in the same commit that bumps `version` in `playground/package.json`, grouped under headings like "LaTeX editor", "Writing", "App feel" and "Fixes". Write in plain language for users, not commit messages.
- The release workflow (`.github/workflows/release.yml`) copies that section into the GitHub release notes, so the changelog shows on the release page. Never ship a version bump without its changelog section.
- Publishing or pushing needs the owner's explicit OK each time. `main` is protected; the owner can bypass it, others open a pull request.
