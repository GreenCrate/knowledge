# Knowledge

A template wiki for a structured collection of things: electronic parts, tools, materials, guides, documents, or anything else. Every entry is a plain Markdown file with YAML frontmatter. A small dependency-free Node engine turns them into a static website for people and into JSON, Markdown and `llms.txt` for AI.

This repo is both the **engine** (`engine/`, `bin/`), which other wikis install as a package so they get its updates, and a **demo wiki** (`content/`) built with it. See [Using the engine in another wiki](#using-the-engine-in-another-wiki).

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
engine/build.mjs              the build (content/ -> dist/), with plugin hooks
engine/lib.mjs                Markdown and frontmatter helpers
engine/static/                base CSS, JS and favicon (copied to dist/assets/)
engine/schema/                JSON Schema for the published resource JSON
bin/knowledge.mjs             CLI: knowledge build | serve | dev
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

Colours, radius, fonts, `--brand-gradient` and `--shadow-rgb` are CSS variables at the top of `engine/static/style.css`. The dark palette is defined twice below them (system preference and explicit choice); keep both blocks in sync. Readers switch Light / Dark / System in the top bar; the choice is saved in `localStorage` (`wiki:theme`). Sidebar icons are in `engine/icons.mjs`; a section picks one with `icon:` in its `_section.md`.

A wiki rebrands without touching the engine: put `static/custom.css` (overrides the variables, light and dark) and, if needed, `static/custom.js` in the wiki's root. They are linked after the engine's files. Any other file in the wiki's `static/` (for example `favicon.svg`) replaces the engine file of the same name.

## Using the engine in another wiki

A wiki keeps only its content, config and overrides, and installs the engine from a git tag of this repo:

```json
{
  "type": "module",
  "scripts": { "build": "knowledge build", "serve": "knowledge serve", "dev": "knowledge dev" },
  "dependencies": { "knowledge-wiki": "git+https://github.com/GreenCrate/knowledge.git#v0.3.0" }
}
```

```
my-wiki/
  content/                    _site.md, sections and resources (same format as here)
  knowledge.config.mjs        optional: labels, icons, plugins
  static/custom.css           optional: colours and extra styles
  schema/resource.schema.json optional: replaces the engine schema
```

**Updating.** Release engine changes here by bumping `version` in `package.json`, committing, and tagging: `git tag v0.4.0 && git push origin main v0.4.0`. In each wiki, change the tag in `package.json` and run `npm install` (or `npm install git+https://github.com/GreenCrate/knowledge.git#v0.4.0`). The lockfile pins the exact commit, so a wiki never changes until you bump it. The repo is public, so installs need no credentials.

**Config.** `knowledge.config.mjs` default-exports an object. All keys are optional:

| Key | What it does |
| --- | --- |
| `labels` | Singular and plural word for entries, e.g. `['component', 'components']`. Used in the sidebar filter, headings, `llms.txt` and `robots.txt`. |
| `defaultType`, `defaultIcon` | Type when frontmatter has none; icon for unknown types. |
| `typeIcons` | `{ type: iconName }` for badges and fallback previews. |
| `icons` | Extra icons `{ name: '<path …/>' }` (24×24 stroke paths). |
| `knownKeys` | Frontmatter keys a plugin handles, so they are not copied into the JSON as extra fields. |
| `plugins` | More objects with the same keys and hooks, e.g. `[components]`. |

**Hooks.** Any config or plugin object can define these functions. Each gets the resource `r` where relevant and an `api` object (`site`, `resources`, `sections`, `resourceById`, `urlOf`, `abs`, `write`, `esc`, `icon`, and on resource pages `linkList` and `previewHtml`). Return `null` or nothing to keep the default.

| Hook | When | Returns |
| --- | --- | --- |
| `loadResource(r, { data, dir, where, fail, content })` | Each resource is read | nothing; add fields to `r`, push ids to `r.extraLinks`, report with `fail(msg)` |
| `validate({ resources, resourceById, fail })` | After the link graph is built | nothing |
| `writeFiles(api)` | Before HTML is written | nothing; write extra files with `api.write(path, text)` |
| `record(r, full, api)`, `index(api)` | JSON output | fields to add |
| `llmsData(api)`, `llms(api)`, `llmsFull(r, api)`, `robotsAllow(api)` | Text outputs | lines, a string, or paths |
| `llmsFullBody(r, api)` | A resource's text in `llms-full.txt` (first hook wins) | a string, or `null` to keep the raw Markdown |
| `headScript(api)`, `headLinks(api, { up })` | Every page's `<head>` | inline JS that runs before first paint; HTML placed after the stylesheets (`up` is the path to the site root) |
| `markdownCtx(r, api)` | Rendering a resource body | renderer options, e.g. `preview(code, { title, pre, height })` for ```` ```html preview ```` fences |
| `cardPreview(r, up, api)`, `cardMeta(r, api)` | Cards | HTML |
| `eyebrow`, `hero`, `sideBlocks`, `dataLinks` `(r, api)` | Resource page | HTML |
| `jsonLd(r, api)`, `structuredDataRows(api)` | Page metadata, Structured data page | fields, HTML rows |
| `headScript(api)` | Every page's `<head>`, before the stylesheets | inline JS that runs before first paint, e.g. to apply a saved look without a flash. Keep it tiny; it blocks rendering. |

The engine's own helpers are importable: `import { renderMarkdown, escapeHtml } from 'knowledge-wiki/lib'`, and `import { build } from 'knowledge-wiki'`.

## Deploying

`.github/workflows/pages.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`. Turn on Pages with "GitHub Actions" as the source in the repository settings. Any static host works: upload `dist/`.
