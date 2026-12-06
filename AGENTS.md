# Notes for AI agents

- Content lives in `content/<section>/<id>.md` (Markdown + YAML frontmatter). Do not edit `dist/`; it is generated.
- Required frontmatter: `title`, `type`, `summary`. Ids are lowercase kebab-case and unique across all sections and resources.
- Link resources with `[[id]]`, `[[id|label]]` or `[[id#anchor]]`, and list close relations in `related: [...]`.
- Keep frontmatter to the supported subset described in README.md (no multi-line strings, no nested lists).
- Run `npm run build && npm test` after changes. The build fails on unknown link targets and missing fields.
- The engine is `engine/` and `bin/`; other wikis install it from a git tag, so keep it generic (no site-specific wording, colours or types). Site-specific behaviour belongs in a wiki's `knowledge.config.mjs` via the hooks listed in README.md.
- An engine change that other wikis should get: bump `version` in package.json and tag `v<version>` (ask before pushing the tag).
