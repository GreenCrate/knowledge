# Knowledge

A template wiki for a structured collection of things: electronic parts, tools, materials, guides, documents, or anything else. Every entry is a plain Markdown file with YAML frontmatter. A small dependency-free Node script turns them into a static website for people and into JSON, Markdown and `llms.txt` for AI.

```bash
npm run build   # content/ -> dist/
npm run dev     # build, then serve on http://localhost:4321
npm test
```

Needs Node 18 or newer. There are no npm dependencies.

## Layout

```
content/
  _site.md                    site title, description, baseUrl + home page text
  <section>/_section.md       a section (category) shown in the sidebar
  <section>/<id>.md           a resource
  <section>/<id>.svg          its visual preview (.svg, .png, .jpg or .webp)
schema/resource.schema.json   JSON Schema for the published resource JSON
scripts/                      build, serve and the Markdown/frontmatter helpers
static/                       CSS, JS and favicon (copied to dist/assets/)
```

## Adding a resource

Create `content/<section>/<id>.md`. The file name is the id: lowercase, kebab-case, unique across the whole site.

```markdown
---
title: TMP117 temperature sensor
type: module                      # free-form: component, tool, guide, document, ...
summary: One sentence for cards, search and llms.txt.
tags: [sensor, i2c]
related: [esp32-devkit]           # ids, shown under "Links to"
specs:                            # ordered facts for the Specs panel
  Accuracy: ±0.1 °C
  Interface: I²C
source: https://example.com/datasheet.pdf
updated: 2026-11-30
---
## Wiring {#wiring}

Connect it to the [[esp32-devkit]]. See [[esp32-pinout-notes#i2c|the I²C pins]].
```

Drop a preview image next to it with the same name (`tmp117-sensor.svg`) or set `preview: some-file.png`. Any other frontmatter keys (for example `pages: 4`) are kept and published in the resource JSON.

The frontmatter parser supports a deliberately small YAML subset: `key: value`, quoted strings, numbers, booleans, inline lists `[a, b]`, block lists (`- item`) and one level of nested `key: value` maps.

## Linking

| What | URL |
| --- | --- |
| Resource page | `/<section>/<id>/` |
| Permanent link (survives moving section) | `/id/<id>/` |
| Heading inside a page | `/<section>/<id>/#<heading-slug>` or a custom `{#anchor}` |
| A spec row | `/<section>/<id>/#spec-<key-slug>` |
| Specs, links, backlinks panels | `#specs`, `#links`, `#backlinks` |
| A card on an overview page | `/<section>/#<id>` |

Inside content, `[[id]]`, `[[id|label]]` and `[[id#anchor]]` link to any resource or section. The build fails on a link to an unknown id, and every resource page lists its **backlinks**.

## Structured output for AI

| File | Contents |
| --- | --- |
| `data/index.json` | All sections and resources: ids, summaries, URLs, links and backlinks |
| `data/resources/<id>.json` | One resource with specs and Markdown body |
| `data/resources/<id>.md` | The original source file |
| `data/sections/<id>.json` | One section and its resources |
| `data/schema.json` | JSON Schema for resources |
| `llms.txt`, `llms-full.txt` | [llms.txt](https://llmstxt.org) entry points, and everything in one file |
| `robots.txt` | Tells known AI crawlers to read `data/` and `llms.txt` and not the HTML pages |

Each HTML page also has `<link rel="alternate">` tags pointing at its JSON and Markdown.

Set `baseUrl` in `content/_site.md` to your public URL to get absolute URLs in the data, canonical links and a `sitemap.xml`.

## Styling

Colours, radius and fonts are CSS variables at the top of `static/style.css`. The dark palette is defined twice below them (system preference and explicit choice); keep both blocks in sync. Readers switch Light / Dark / System in the top bar; the choice is saved in `localStorage` (`wiki:theme`). Sidebar icons are in `scripts/icons.mjs`; a section picks one with `icon:` in its `_section.md`.

## Deploying

`.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`. Turn on Pages with "GitHub Actions" as the source in the repository settings. Any static host works: upload `dist/`.
