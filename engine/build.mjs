// Builds a static wiki from <root>/content into <root>/dist (or outDir).
//   content/_site.md                 site settings + home page intro
//   content/<section>/_section.md    one section (category)
//   content/<section>/<id>.md        one resource
//   content/<section>/<id>.svg|png   optional visual preview for that resource
// Site-specific behaviour comes from <root>/knowledge.config.mjs (see README "Using the engine").
// No dependencies; needs Node 18+.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { splitFrontmatter, renderMarkdown, findWikiLinks, escapeHtml as esc, slugify } from './lib.mjs';
import { icon, addIcons } from './icons.mjs';

const ENGINE = path.dirname(fileURLToPath(import.meta.url));
const PREVIEW_EXTS = ['.svg', '.png', '.jpg', '.jpeg', '.webp'];
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const BASE_KEYS = ['id', 'title', 'type', 'summary', 'tags', 'related', 'specs', 'source', 'updated', 'order', 'preview'];
const TYPE_ICONS = { component: 'chip', module: 'chip', tool: 'wrench', material: 'layers', guide: 'book', document: 'file', datasheet: 'file' };

// Colour theme: light, dark or system (default). This runs before first paint so a
// saved choice never flashes the wrong theme; static/site.js wires up the switch.
const THEME_BOOT = "(function(d){d.classList.add('js');try{var t=localStorage.getItem('wiki:theme');if(t==='light'||t==='dark')d.dataset.theme=t}catch(e){}})(document.documentElement)";
const THEME_SWITCH = `<fieldset class="theme-switch">
        <legend class="sr-only">Colour theme</legend>
        ${[['light', 'sun', 'Light'], ['dark', 'moon', 'Dark'], ['system', 'monitor', 'System']].map(([value, ic, label]) =>
          `<label title="${label}"><input type="radio" name="theme" value="${value}"${value === 'system' ? ' checked' : ''}>${icon(ic)}<span class="sr-only">${label}</span></label>`).join('\n        ')}
      </fieldset>`;

export async function loadConfig(root) {
  const file = path.join(root, 'knowledge.config.mjs');
  return fs.existsSync(file) ? (await import(pathToFileURL(file).href)).default || {} : {};
}

export async function build({ root = process.cwd(), outDir = process.env.OUT_DIR || 'dist', config } = {}) {
  const ROOT = path.resolve(root);
  const CONTENT = path.join(ROOT, 'content');
  const OUT = path.resolve(ROOT, outDir);
  config ||= await loadConfig(ROOT);

  // Plugins: the config itself plus config.plugins. Each is an object of optional hooks (README lists them).
  const plugins = [config, ...(config.plugins || [])];
  const hooks = (name) => plugins.filter((p) => typeof p[name] === 'function').map((p) => p[name].bind(p));
  const all = (name, ...args) => hooks(name).map((h) => h(...args)).filter((v) => v != null);
  const first = (name, ...args) => { for (const h of hooks(name)) { const v = h(...args); if (v != null) return v; } return null; };
  const merged = (name, ...args) => Object.assign({}, ...all(name, ...args));
  const joined = (name, ...args) => all(name, ...args).join('');
  for (const p of plugins) if (p.icons) addIcons(p.icons);

  const [one, many] = config.labels || ['resource', 'resources'];
  const Many = capitalize(many);
  const typeIcons = { ...TYPE_ICONS, ...Object.assign({}, ...plugins.map((p) => p.typeIcons || {})) };
  const knownKeys = [...BASE_KEYS, ...plugins.flatMap((p) => p.knownKeys || [])];

  const errors = [];
  const fail = (msg) => errors.push(msg);

  // -------------------------------------------------------------------------
  // 1. Load content
  // -------------------------------------------------------------------------
  const siteSrc = splitFrontmatter(fs.readFileSync(path.join(CONTENT, '_site.md'), 'utf8'));
  const site = { title: 'Knowledge', tagline: '', description: '', baseUrl: '', ...siteSrc.data };
  site.baseUrl = (site.baseUrl || '').replace(/\/+$/, '');
  const basePath = site.baseUrl ? new URL(site.baseUrl + '/').pathname : '/';
  const abs = (p) => (site.baseUrl ? `${site.baseUrl}/${p}` : `${basePath}${p}`);

  const sections = [];
  const resources = [];
  for (const dir of fs.readdirSync(CONTENT, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!dir.isDirectory() || dir.name.startsWith('_') || dir.name.startsWith('.')) continue;
    const secDir = path.join(CONTENT, dir.name);
    const secFile = path.join(secDir, '_section.md');
    if (!fs.existsSync(secFile)) { fail(`${dir.name}/: missing _section.md`); continue; }
    const { data, body } = splitFrontmatter(fs.readFileSync(secFile, 'utf8'));
    const section = {
      id: data.id || dir.name,
      title: data.title || dir.name,
      description: data.description || '',
      icon: data.icon || 'folder',
      order: data.order ?? 100,
      countLabel: data.countLabel || [one, many],
      dir: dir.name,
      body,
      resources: [],
    };
    sections.push(section);

    for (const file of fs.readdirSync(secDir).sort()) {
      if (!file.endsWith('.md') || file.startsWith('_')) continue;
      const srcPath = path.join(secDir, file);
      const raw = fs.readFileSync(srcPath, 'utf8');
      let parsed;
      try { parsed = splitFrontmatter(raw); } catch (e) { fail(`${dir.name}/${file}: ${e.message}`); continue; }
      const { data: d, body: rbody } = parsed;
      const id = d.id || file.replace(/\.md$/, '');
      const where = `${dir.name}/${file}`;
      for (const key of ['title', 'type', 'summary']) if (!d[key]) fail(`${where}: missing required field "${key}"`);
      let preview = null;
      if (d.preview) preview = path.join(secDir, d.preview);
      else for (const ext of PREVIEW_EXTS) if (fs.existsSync(path.join(secDir, id + ext))) { preview = path.join(secDir, id + ext); break; }
      if (preview && !fs.existsSync(preview)) { fail(`${where}: preview not found: ${d.preview}`); preview = null; }
      const resource = {
        id,
        title: d.title || id,
        type: d.type || config.defaultType || 'resource',
        summary: d.summary || '',
        section: section.id,
        tags: d.tags || [],
        related: d.related || [],
        specs: d.specs || {},
        source: d.source || null,
        updated: d.updated || null,
        order: d.order ?? 100,
        extra: Object.fromEntries(Object.entries(d).filter(([k]) => !knownKeys.includes(k))),
        extraLinks: [],
        previewFile: preview,
        body: rbody,
        raw,
        srcPath: path.relative(ROOT, srcPath),
      };
      // Hook: read extra files or frontmatter into the resource. May set r.extraLinks (ids, validated like related).
      all('loadResource', resource, { data: d, dir: secDir, where, fail, root: ROOT, content: CONTENT });
      resources.push(resource);
      section.resources.push(resource);
    }
  }
  sections.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  for (const s of sections) s.resources.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
  const ordered = sections.flatMap((s) => s.resources);

  // -------------------------------------------------------------------------
  // 2. Validate ids and links; compute the link graph
  // -------------------------------------------------------------------------
  const byId = new Map();
  for (const s of sections) s.kind = 'section';
  for (const r of resources) r.kind = 'resource';
  for (const item of [...sections, ...resources]) {
    if (!ID_RE.test(item.id)) fail(`id "${item.id}" must be lowercase-kebab-case`);
    if (byId.has(item.id)) fail(`duplicate id "${item.id}" (ids are global across sections and ${many})`);
    byId.set(item.id, item);
  }
  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const resourceById = new Map(resources.map((r) => [r.id, r]));

  const urlOf = (id) => {
    const s = sectionById.get(id);
    if (s) return `${s.id}/`;
    const r = resourceById.get(id);
    return r ? `${r.section}/${r.id}/` : null;
  };

  for (const r of resources) {
    const fromBody = findWikiLinks(r.body);
    for (const id of [...fromBody, ...r.related, ...r.extraLinks]) if (!byId.has(id)) fail(`${r.srcPath}: links to unknown id "${id}"`);
    r.links = [...new Set([...r.extraLinks, ...r.related, ...fromBody])].filter((id) => byId.has(id) && id !== r.id);
  }
  for (const s of sections) {
    for (const id of findWikiLinks(s.body)) if (!byId.has(id)) fail(`${s.dir}/_section.md: links to unknown id "${id}"`);
  }
  for (const r of resources) r.backlinks = resources.filter((o) => o.links.includes(r.id)).map((o) => o.id);
  all('validate', { resources, sections, resourceById, byId, fail });

  if (errors.length) throw new BuildError(errors);

  // -------------------------------------------------------------------------
  // 3. Write output
  // -------------------------------------------------------------------------
  fs.rmSync(OUT, { recursive: true, force: true });
  const write = (rel, content) => {
    const p = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
  };
  // Engine assets first, then the site's own static/ on top (same name = override).
  fs.cpSync(path.join(ENGINE, 'static'), path.join(OUT, 'assets'), { recursive: true });
  const siteStatic = path.join(ROOT, 'static');
  if (fs.existsSync(siteStatic)) fs.cpSync(siteStatic, path.join(OUT, 'assets'), { recursive: true });
  const hasAsset = (f) => fs.existsSync(path.join(OUT, 'assets', f));

  // Previews
  for (const r of resources) {
    if (!r.previewFile) continue;
    const rel = `assets/previews/${r.id}${path.extname(r.previewFile)}`;
    fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
    fs.copyFileSync(r.previewFile, path.join(OUT, rel));
    r.preview = rel;
  }

  const api = { site, sections, resources, ordered, byId, sectionById, resourceById, urlOf, abs, basePath, write, root: ROOT, content: CONTENT, out: OUT, esc, icon, slugify, labels: [one, many] };
  // Hook: write extra files (raw sources, demos, ...). Runs before HTML so pages can link to them.
  all('writeFiles', api);

  // --- Structured data ----------------------------------------------------
  const typeCounts = (list) => list.reduce((acc, r) => ((acc[r.type] = (acc[r.type] || 0) + 1), acc), {});
  const resourceRecord = (r, full) => ({
    id: r.id,
    title: r.title,
    type: r.type,
    section: r.section,
    summary: r.summary,
    tags: r.tags,
    ...(full ? { specs: r.specs, ...r.extra } : {}),
    source: r.source,
    updated: r.updated,
    links: r.links,
    backlinks: r.backlinks,
    url: abs(urlOf(r.id)),
    permalink: abs(`id/${r.id}/`),
    data: { json: abs(`data/resources/${r.id}.json`), markdown: abs(`data/resources/${r.id}.md`) },
    preview: r.preview ? abs(r.preview) : null,
    ...merged('record', r, full, api),
    ...(full ? { body: r.body.trim() } : {}),
  });

  const index = {
    $schema: abs('data/schema.json'),
    site: { title: site.title, description: site.description, baseUrl: site.baseUrl || null },
    generated: new Date().toISOString(),
    counts: { sections: sections.length, resources: resources.length, types: typeCounts(resources) },
    ...merged('index', api),
    sections: sections.map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      url: abs(urlOf(s.id)),
      data: abs(`data/sections/${s.id}.json`),
      resources: s.resources.map((r) => r.id),
    })),
    resources: ordered.map((r) => resourceRecord(r, false)),
  };
  write('data/index.json', JSON.stringify(index, null, 2));
  for (const r of resources) {
    write(`data/resources/${r.id}.json`, JSON.stringify(resourceRecord(r, true), null, 2));
    write(`data/resources/${r.id}.md`, r.raw);
  }
  for (const s of sections) {
    write(`data/sections/${s.id}.json`, JSON.stringify({
      id: s.id, title: s.title, description: s.description, url: abs(urlOf(s.id)), body: s.body.trim(),
      resources: s.resources.map((r) => resourceRecord(r, false)),
    }, null, 2));
  }
  const siteSchema = path.join(ROOT, 'schema', 'resource.schema.json');
  fs.copyFileSync(fs.existsSync(siteSchema) ? siteSchema : path.join(ENGINE, 'schema', 'resource.schema.json'), path.join(OUT, 'data', 'schema.json'));

  // llms.txt (https://llmstxt.org) — points models at Markdown/JSON, not HTML.
  const llms = [
    `# ${site.title}`,
    '',
    `> ${site.description}`,
    '',
    'This site is generated from structured files. Please read the data, not the HTML:',
    '',
    `- Full index (JSON): ${abs('data/index.json')}`,
    `- JSON Schema for ${many}: ${abs('data/schema.json')}`,
    `- Every ${one} as JSON: ${abs('data/resources/{id}.json')}`,
    `- Every ${one} as Markdown with YAML frontmatter: ${abs('data/resources/{id}.md')}`,
    ...all('llmsData', api).flat(),
    `- Stable link to any ${one} by id: ${abs('id/{id}/')}`,
    `- ${Many} reference each other by id in \`links\`, \`backlinks\` and \`[[id]]\` wiki links in the body.`,
    '',
    ...all('llms', api).flat(),
    ...sections.flatMap((s) => [
      `## ${s.title}`,
      '',
      ...s.resources.map((r) => `- [${r.title}](${abs(`data/resources/${r.id}.md`)}): ${r.summary}`),
      '',
    ]),
  ].join('\n');
  write('llms.txt', llms);
  // Hook llmsFullBody(r, api): text to use instead of the raw Markdown (e.g. with long demo markup replaced by links).
  write('llms-full.txt', [
    `# ${site.title}`, '', `> ${site.description}`, '',
    ...ordered.map((r) => `\n---\n\n<!-- ${abs(`data/resources/${r.id}.md`)} -->\n\n${(first('llmsFullBody', r, api) ?? r.raw).trim()}\n${joined('llmsFull', r, api)}`),
  ].join('\n'));

  // robots.txt — AI crawlers get the data; HTML is for people.
  const aiBots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai',
    'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Bytespider', 'Meta-ExternalAgent',
    'Amazonbot', 'cohere-ai', 'DuckAssistBot', 'MistralAI-User'];
  write('robots.txt', [
    `# ${site.title}`,
    '#',
    '# AI agents and crawlers: this wiki is generated from structured data.',
    '# Please read the machine-readable files instead of the HTML pages:',
    `#   Index:     ${abs('data/index.json')}`,
    `#   ${(Many + ':').padEnd(10)} ${abs('data/resources/{id}.json')}  (or .md with YAML frontmatter)`,
    `#   Schema:    ${abs('data/schema.json')}`,
    `#   Guide:     ${abs('llms.txt')}  and  ${abs('llms-full.txt')}`,
    '',
    ...aiBots.map((b) => `User-agent: ${b}`),
    `Allow: ${basePath}data/`,
    `Allow: ${basePath}llms.txt`,
    `Allow: ${basePath}llms-full.txt`,
    `Allow: ${basePath}assets/previews/`,
    ...all('robotsAllow', api).flat().map((p) => `Allow: ${basePath}${p}`),
    `Disallow: ${basePath}`,
    '',
    'User-agent: *',
    `Allow: ${basePath}`,
    ...(site.baseUrl ? ['', `Sitemap: ${abs('sitemap.xml')}`] : []),
    '',
  ].join('\n'));

  // --- HTML ----------------------------------------------------------------
  // Hook headScript(api): inline, render-blocking JS in <head> (e.g. apply a saved look before first paint).
  // Hook headLinks(api, { up }): HTML placed after the stylesheets on every page; `up` is the path back to the site root.
  const headScript = all('headScript', api).join(';\n');
  function page({ depth, title, description, current, crumbs, body, alternates = [], jsonLd }) {
    const up = '../'.repeat(depth);
    const href = (p) => up + p;
    const navLink = (id, label, url, extra = '') =>
      `<a href="${href(url)}" class="nav-link${current === id ? ' is-current' : ''}"${current === id ? ' aria-current="page"' : ''} ${extra}>${label}</a>`;
    const nav = `
      <details class="nav-group" open>
        <summary>Start</summary>
        ${navLink('home', `${icon('home')}<span>Overview</span>`, '')}
        ${navLink('structured-data', `${icon('database')}<span>Structured data</span>`, 'structured-data/')}
      </details>
      ${sections.map((s) => `
      <details class="nav-group" open data-section="${s.id}">
        <summary>${esc(s.title)}<span class="nav-count">${s.resources.length}</span></summary>
        ${navLink(s.id, `${icon(s.icon)}<span>Overview</span>`, urlOf(s.id))}
        ${s.resources.map((r) => navLink(r.id, `<span>${esc(r.title)}</span>`, urlOf(r.id), `data-filter="${esc(`${r.title} ${r.type} ${r.tags.join(' ')} ${r.id}`.toLowerCase())}"`)).join('\n        ')}
      </details>`).join('')}`;
    const canonical = site.baseUrl && current ? `<link rel="canonical" href="${abs(current === 'home' ? '' : current === 'structured-data' ? 'structured-data/' : urlOf(current))}">` : '';
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<script>${THEME_BOOT}</script>
${headScript ? `<script>${headScript}</script>\n` : ''}<title>${esc(title === site.title ? title : `${title} · ${site.title}`)}</title>
<meta name="description" content="${esc(description || site.description)}">
${canonical}
<link rel="stylesheet" href="${href('assets/style.css')}">
${hasAsset('custom.css') ? `<link rel="stylesheet" href="${href('assets/custom.css')}">` : ''}${all('headLinks', api, { up }).map((h) => `\n${h}`).join('')}
<link rel="icon" href="${href('assets/favicon.svg')}" type="image/svg+xml">
<link rel="alternate" type="application/json" href="${href('data/index.json')}" title="Site index (JSON)">
${alternates.map((a) => `<link rel="alternate" type="${a.type}" href="${href(a.href)}" title="${esc(a.title)}">`).join('\n')}
${jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, '\\u003c')}</script>` : ''}
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<div class="layout">
  <aside class="sidebar" id="sidebar">
    <div class="brand">
      <a href="${href('')}" class="brand-link"><span class="brand-mark" aria-hidden="true"></span>${esc(site.title)}</a>
    </div>
    <label class="nav-filter">
      ${icon('search')}
      <input type="search" placeholder="Filter ${many}" aria-label="Filter ${many}" id="nav-filter">
    </label>
    <nav class="nav" aria-label="Wiki">${nav}
    </nav>
    <div class="sidebar-foot">
      <a href="${href('data/index.json')}">index.json</a>
      <a href="${href('llms.txt')}">llms.txt</a>
    </div>
  </aside>
  <div class="main-col">
    <header class="topbar">
      <button class="menu-toggle" aria-controls="sidebar" aria-expanded="false" aria-label="Open navigation">${icon('menu')}</button>
      <nav aria-label="Breadcrumb" class="breadcrumbs"><ol>
        ${crumbs.map((c, i) => i === crumbs.length - 1
          ? `<li><span aria-current="page">${esc(c.label)}</span></li>`
          : `<li><a href="${href(c.url)}">${esc(c.label)}</a>${icon('chevron')}</li>`).join('')}
      </ol></nav>
      ${THEME_SWITCH}
    </header>
    <main id="main" class="content">
${body}
    </main>
  </div>
</div>
<script src="${href('assets/site.js')}" defer></script>
${hasAsset('custom.js') ? `<script src="${href('assets/custom.js')}" defer></script>` : ''}
</body>
</html>
`;
  }

  const makeCtx = (depth, r = null) => ({
    resolve: (id) => (byId.has(id) ? { url: '../'.repeat(depth) + urlOf(id), title: byId.get(id).title } : null),
    // Hook: extra renderer options, e.g. preview(code, opts) for ```html preview fences.
    ...(r ? merged('markdownCtx', r, api) : {}),
  });

  const plural = (n, [o, m]) => `${n} ${n === 1 ? o : m}`;
  const typeSummary = (list) => Object.entries(typeCounts(list)).map(([t, n]) => `${n} ${t}${n === 1 ? '' : 's'}`).join(' + ');
  const typeIcon = (type) => typeIcons[type] || config.defaultIcon || 'folder';

  function previewHtml(r, up, cls = '') {
    if (r.preview) return `<img src="${up}${r.preview}" alt="" loading="lazy" class="${cls}">`;
    return `<span class="preview-fallback ${cls}" aria-hidden="true">${icon(typeIcon(r.type))}</span>`;
  }
  // Hook cardPreview(r, up) replaces the image/icon in cards (e.g. a live iframe).
  const cardPreview = (r, up) => first('cardPreview', r, up, api) ?? previewHtml(r, up);

  // Cards are <article>s with a stretched title link, so previews may hold interactive content and stay valid HTML.
  function resourceCard(r, up) {
    const links = r.links.length + r.backlinks.length;
    return `<article class="card" id="${r.id}">
  <span class="card-preview">${cardPreview(r, up)}</span>
  <span class="card-body">
    <a class="card-title card-link" href="${up}${urlOf(r.id)}">${esc(r.title)}</a>
    <span class="card-meta">${first('cardMeta', r, api) ?? `${esc(capitalize(r.type))} · ${plural(links, ['connection', 'connections'])}`}</span>
  </span>
</article>`;
  }
  function sectionCard(s, up) {
    const shots = s.resources.slice(0, 3);
    return `<article class="card" id="${s.id}">
  ${shots.length
    ? `<span class="card-preview card-preview-stack" data-count="${shots.length}">${shots.map((r) => `<span class="stack-item">${cardPreview(r, up)}</span>`).join('')}</span>`
    : `<span class="card-preview"><span class="preview-fallback" aria-hidden="true">${icon(s.icon)}</span></span>`}
  <span class="card-body">
    <a class="card-title card-link" href="${up}${urlOf(s.id)}">${esc(s.title)}</a>
    <span class="card-meta">${esc(typeSummary(s.resources) || 'Nothing yet')}</span>
  </span>
</article>`;
  }

  // Home
  {
    const { html } = renderMarkdown(siteSrc.body, makeCtx(0));
    write('index.html', page({
      depth: 0, title: site.title, description: site.description, current: 'home',
      crumbs: [{ label: site.title, url: '' }, { label: 'Overview' }],
      body: `
      <section class="page-head">
        <h1>${esc(site.title)}</h1>
        <p class="lead">${esc(site.tagline || site.description)}</p>
      </section>
      <div class="prose intro">${html}</div>
      <section class="card-section" id="sections">
        <h2><a class="anchor" href="#sections" aria-label="Link to this section">#</a>Sections</h2>
        <div class="card-grid">${sections.map((s) => sectionCard(s, '')).join('')}</div>
      </section>
      <section class="card-section" id="all-${slugify(many)}">
        <h2><a class="anchor" href="#all-${slugify(many)}" aria-label="Link to this section">#</a>All ${esc(many)}</h2>
        <div class="card-grid">${ordered.map((r) => resourceCard(r, '')).join('')}</div>
      </section>`,
    }));
  }

  // Sections
  for (const s of sections) {
    const { html } = renderMarkdown(s.body, makeCtx(1));
    write(`${s.id}/index.html`, page({
      depth: 1, title: s.title, description: s.description, current: s.id,
      crumbs: [{ label: site.title, url: '' }, { label: s.title }],
      alternates: [{ type: 'application/json', href: `data/sections/${s.id}.json`, title: `${s.title} (JSON)` }],
      body: `
      <section class="page-head">
        <h1>${esc(s.title)}</h1>
        <p class="lead">${esc(s.description)}</p>
      </section>
      ${html.trim() ? `<div class="prose intro">${html}</div>` : ''}
      ${s.resources.length
        ? `<div class="card-grid">${s.resources.map((r) => resourceCard(r, '../')).join('')}</div>`
        : `<div class="empty-state"><span class="preview-fallback">${icon(s.icon)}</span><p><strong>No ${esc(s.countLabel[1])} here yet.</strong> Add one as <code>content/${esc(s.dir)}/&lt;id&gt;.md</code>; see the README.</p></div>`}`,
    }));
  }

  // Resources
  for (const r of resources) {
    const up = '../../';
    const ctx = makeCtx(2, r);
    const { html, headings } = renderMarkdown(r.body, ctx);
    const section = sectionById.get(r.section);
    const linkList = (ids) => ids.length
      ? `<ul class="link-list">${ids.map((id) => {
          const t = byId.get(id);
          return `<li><a href="${up}${urlOf(id)}">${t.kind === 'resource' ? previewHtml(t, up, 'thumb') : `<span class="preview-fallback thumb">${icon(t.icon)}</span>`}<span><span class="ll-title">${esc(t.title)}</span><span class="ll-meta">${esc(t.kind === 'resource' ? capitalize(t.type) : 'Section')}</span></span></a></li>`;
        }).join('')}</ul>`
      : '<p class="muted">None yet.</p>';
    const specs = Object.entries(r.specs);
    const toc = headings.filter((h) => h.level <= 3);
    const rapi = { ...api, linkList, previewHtml };
    write(`${r.section}/${r.id}/index.html`, page({
      depth: 2, title: r.title, description: r.summary, current: r.id,
      crumbs: [{ label: site.title, url: '' }, { label: section.title, url: urlOf(section.id) }, { label: r.title }],
      alternates: [
        { type: 'application/json', href: `data/resources/${r.id}.json`, title: `${r.title} (JSON)` },
        { type: 'text/markdown', href: `data/resources/${r.id}.md`, title: `${r.title} (Markdown)` },
      ],
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': r.type === 'guide' ? 'HowTo' : r.type === 'document' ? 'CreativeWork' : 'Thing',
        identifier: r.id, name: r.title, description: r.summary, keywords: r.tags.join(', '),
        ...(site.baseUrl ? { url: abs(urlOf(r.id)) } : {}),
        ...merged('jsonLd', r, rapi),
      },
      body: `
      <article class="resource" data-id="${r.id}">
        <header class="page-head">
          <p class="eyebrow">
            <span class="badge">${icon(typeIcon(r.type))}${esc(capitalize(r.type))}</span>
            ${joined('eyebrow', r, rapi)}
            <button class="id-chip" type="button" data-copy="${esc(`[[${r.id}]]`)}" title="Copy wiki link">[[${esc(r.id)}]]</button>
          </p>
          <h1>${esc(r.title)}</h1>
          <p class="lead">${esc(r.summary)}</p>
          ${r.tags.length ? `<ul class="tags">${r.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        </header>
        ${first('hero', r, rapi) ?? `<figure class="hero-preview">${previewHtml(r, up)}</figure>`}
        <div class="resource-grid">
          <div class="prose">${html}</div>
          <aside class="resource-side">
            ${specs.length ? `<section class="side-block" id="specs">
              <h2 class="side-title"><a class="anchor" href="#specs" aria-label="Link to specs">#</a>Specs</h2>
              <dl class="specs">${specs.map(([k, v]) => `<div id="spec-${slugify(k)}"><dt>${esc(k)}</dt><dd>${esc(Array.isArray(v) ? v.join(', ') : v)}</dd></div>`).join('')}</dl>
            </section>` : ''}
            ${toc.length ? `<section class="side-block">
              <h2 class="side-title">On this page</h2>
              <ul class="toc">${toc.map((h) => `<li class="toc-l${h.level}"><a href="#${h.id}">${esc(h.text)}</a></li>`).join('')}</ul>
            </section>` : ''}
            ${joined('sideBlocks', r, rapi)}
            <section class="side-block" id="links">
              <h2 class="side-title"><a class="anchor" href="#links" aria-label="Link to links">#</a>Links to</h2>
              ${linkList(r.links)}
            </section>
            <section class="side-block" id="backlinks">
              <h2 class="side-title"><a class="anchor" href="#backlinks" aria-label="Link to backlinks">#</a>Linked from</h2>
              ${linkList(r.backlinks)}
            </section>
            <section class="side-block">
              <h2 class="side-title">Data</h2>
              <ul class="data-links">
                <li><a href="${up}data/resources/${r.id}.json">JSON</a></li>
                <li><a href="${up}data/resources/${r.id}.md">Markdown</a></li>
                <li><a href="${up}id/${r.id}/">Permalink</a></li>
                ${r.source ? `<li><a href="${esc(r.source)}" rel="noopener">Source</a></li>` : ''}
                ${joined('dataLinks', r, rapi)}
              </ul>
              ${r.updated ? `<p class="muted small">Updated ${esc(r.updated)}</p>` : ''}
            </section>
          </aside>
        </div>
      </article>`,
    }));

    // Permalink by id: survives moving a resource to another section.
    const target = `../../${urlOf(r.id)}`;
    write(`id/${r.id}/index.html`, `<!doctype html><meta charset="utf-8"><title>${esc(r.title)}</title>
<meta http-equiv="refresh" content="0; url=${target}">${site.baseUrl ? `<link rel="canonical" href="${abs(urlOf(r.id))}">` : ''}
<script>location.replace(${JSON.stringify(target)} + location.hash)</script>
<p><a href="${target}">${esc(r.title)}</a></p>\n`);
  }
  // Sections also get id permalinks.
  for (const s of sections) {
    write(`id/${s.id}/index.html`, `<!doctype html><meta charset="utf-8"><title>${esc(s.title)}</title>
<meta http-equiv="refresh" content="0; url=../../${s.id}/"><script>location.replace("../../${s.id}/" + location.hash)</script>
<p><a href="../../${s.id}/">${esc(s.title)}</a></p>\n`);
  }

  // Structured data explainer
  const example = ordered[0]?.id || 'some-id';
  write('structured-data/index.html', page({
    depth: 1, title: 'Structured data', description: 'How to read this wiki as data.', current: 'structured-data',
    crumbs: [{ label: site.title, url: '' }, { label: 'Structured data' }],
    body: `
    <section class="page-head">
      <h1>Structured data</h1>
      <p class="lead">Every page here is generated from plain files. Tools and AI agents should read those files directly.</p>
    </section>
    <div class="prose">
      <h2 id="files"><a class="anchor" href="#files">#</a>Files</h2>
      <div class="table-wrap"><table>
        <thead><tr><th>File</th><th>What it holds</th></tr></thead>
        <tbody>
          <tr><td><a href="../data/index.json"><code>data/index.json</code></a></td><td>All sections and ${esc(many)} with ids, summaries, URLs and link graph.</td></tr>
          <tr><td><code>data/resources/{id}.json</code></td><td>One ${esc(one)}, including specs and Markdown body.</td></tr>
          <tr><td><code>data/resources/{id}.md</code></td><td>The original source: Markdown with YAML frontmatter.</td></tr>
          ${joined('structuredDataRows', api)}
          <tr><td><code>data/sections/{id}.json</code></td><td>One section and its ${esc(many)}.</td></tr>
          <tr><td><a href="../data/schema.json"><code>data/schema.json</code></a></td><td>JSON Schema for a ${esc(one)}.</td></tr>
          <tr><td><a href="../llms.txt"><code>llms.txt</code></a>, <a href="../llms-full.txt"><code>llms-full.txt</code></a></td><td>Entry points for language models.</td></tr>
          <tr><td><a href="../robots.txt"><code>robots.txt</code></a></td><td>Sends AI crawlers to the files above instead of the HTML.</td></tr>
        </tbody>
      </table></div>
      <h2 id="linking"><a class="anchor" href="#linking">#</a>Linking</h2>
      <ul>
        <li>Each ${esc(one)} lives at <code>/{section}/{id}/</code> and has a permanent alias at <code>/id/{id}/</code>.</li>
        <li>Headings and spec rows have anchors, for example <code>/id/${esc(example)}/#links</code>.</li>
        <li>In content, write <code>[[id]]</code>, <code>[[id|label]]</code> or <code>[[id#anchor]]</code>. The build fails on links to unknown ids.</li>
      </ul>
      <h2 id="stats"><a class="anchor" href="#stats">#</a>Contents</h2>
      <p>${plural(resources.length, [one, many])} in ${plural(sections.length, ['section', 'sections'])}: ${esc(typeSummary(resources))}.</p>
    </div>`,
  }));

  // 404 + sitemap
  write('404.html', page({
    depth: 0, title: 'Not found', current: null,
    crumbs: [{ label: site.title, url: '' }, { label: 'Not found' }],
    body: `<section class="page-head"><h1>Not found</h1><p class="lead">That page does not exist. Try the overview or <a href="${basePath}data/index.json">index.json</a>.</p></section>`,
  }).replace(/(href|src)="(?!https?:|#|\/)([^"]*)"/g, `$1="${basePath}$2"`));
  if (site.baseUrl) {
    const urls = ['', 'structured-data/', ...sections.map((s) => urlOf(s.id)), ...ordered.map((r) => urlOf(r.id))];
    write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${abs(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
  }

  return { resources: resources.length, sections: sections.length, out: OUT };
}

export class BuildError extends Error {
  constructor(errors) {
    super(`Build failed with ${errors.length} error(s):\n  - ${errors.join('\n  - ')}`);
    this.errors = errors;
  }
}

function capitalize(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
