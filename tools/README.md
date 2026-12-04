# Antigravity maintainer tools

Run these commands from the repository root with Node.js 24 and npm.

```sh
npm ci --prefix tools --ignore-scripts
npm run --prefix tools typecheck
npm test --prefix tools
```

- `tools/check-skills [SKILLS_DIRECTORY]` checks skill metadata and local references.
- `tools/sync-skills --check` compares the checkout with the pinned public skills. To import a commit from a local upstream clone, run `tools/sync-skills <full-sha> --source /path/to/skills`.
- `tools/package-plugin /tmp/render-plugin.zip` builds a reproducible ZIP and validates the checkout and archive with the Antigravity CLI (`agy`).

Dependencies are for maintainers and CI. The release ZIP includes only the plugin manifest, MCP configuration, README, license, assets, skills, and shared references.
