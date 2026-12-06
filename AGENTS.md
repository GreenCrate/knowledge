# Notes for AI agents

- Content lives in `content/<section>/<id>.md` (Markdown + YAML frontmatter). Do not edit `dist/`; it is generated.
- Required frontmatter: `title`, `type`, `summary`. Ids are lowercase kebab-case and unique across all sections and resources.
- Link resources with `[[id]]`, `[[id|label]]` or `[[id#anchor]]`, and list close relations in `related: [...]`.
- Keep frontmatter to the supported subset described in README.md (no multi-line strings, no nested lists).
- Run `npm run build && npm test` after changes. The build fails on unknown link targets and missing fields.
