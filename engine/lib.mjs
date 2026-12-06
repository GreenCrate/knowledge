// Small, dependency-free helpers: a frontmatter parser for a documented YAML
// subset, and a Markdown renderer with [[wiki-link]] support.

// ---------------------------------------------------------------------------
// Frontmatter
// ---------------------------------------------------------------------------
// Supported YAML subset (see README "Data format"):
//   key: scalar            strings, "quoted", 'quoted', numbers, true/false, null
//   key: [a, b, "c d"]     inline list
//   key:                   block list of scalars
//     - a
//   key:                   one-level map of scalars (insertion order kept)
//     Name: value
//   # comment lines

export function splitFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  return { data: parseYamlSubset(m[1]), body: m[2] };
}

export function parseYamlSubset(src) {
  const out = {};
  const lines = src.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (/^\s/.test(line)) throw new Error(`Unexpected indentation: "${line}"`);
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!m) throw new Error(`Cannot parse line: "${line}"`);
    const [, key, rest] = m;
    if (rest !== '') { out[key] = parseScalarOrList(rest); continue; }
    // Block value: collect indented lines.
    const block = [];
    while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || !lines[i + 1].trim())) {
      i++;
      if (lines[i].trim() && !lines[i].trim().startsWith('#')) block.push(lines[i].trim());
    }
    if (block.length === 0) out[key] = null;
    else if (block.every((l) => l.startsWith('- '))) out[key] = block.map((l) => parseScalar(l.slice(2).trim()));
    else {
      const map = {};
      for (const l of block) {
        const mm = l.match(/^("[^"]*"|'[^']*'|[^:]+):\s*(.*)$/);
        if (!mm) throw new Error(`Cannot parse map entry under "${key}": "${l}"`);
        map[String(parseScalar(mm[1].trim()))] = parseScalarOrList(mm[2]);
      }
      out[key] = map;
    }
  }
  return out;
}

// Drop a trailing "  # comment" that is outside quotes. A value that starts with # (like #2f7d5b) is kept.
function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) { if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") q = ch;
    else if (ch === '#' && i > 0 && /\s/.test(s[i - 1])) return s.slice(0, i);
  }
  return s;
}

function parseScalarOrList(s) {
  s = stripComment(s).trim();
  if (s.startsWith('[') && s.endsWith(']')) {
    const inner = s.slice(1, -1).trim();
    if (!inner) return [];
    const items = [];
    let cur = '', q = null;
    for (const ch of inner) {
      if (q) { cur += ch; if (ch === q) q = null; }
      else if (ch === '"' || ch === "'") { q = ch; cur += ch; }
      else if (ch === ',') { items.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    items.push(cur.trim());
    return items.map(parseScalar);
  }
  return parseScalar(s);
}

function parseScalar(s) {
  s = s.trim();
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) return JSON.parse(s);
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) return s.slice(1, -1).replace(/''/g, "'");
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null' || s === '~' || s === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return s;
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

export function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

// Matches [[target]], [[target|label]], [[target#anchor]], [[target#anchor|label]]
export const WIKI_LINK_RE = /\[\[([a-z0-9-]+)(#[a-z0-9-]+)?(?:\|([^\]]+))?\]\]/g;

export function findWikiLinks(md) {
  const ids = new Set();
  for (const m of md.matchAll(WIKI_LINK_RE)) ids.add(m[1]);
  return [...ids];
}

/**
 * Render Markdown to HTML.
 * @param {string} md
 * @param {{ resolve: (id: string) => {url: string, title: string} | null }} ctx
 * @returns {{ html: string, headings: {level:number, id:string, text:string}[] }}
 */
export function renderMarkdown(md, ctx) {
  const headings = [];
  const usedIds = new Set();
  const html = renderBlocks(md.replace(/\r\n/g, '\n').split('\n'), ctx, headings, usedIds);
  return { html, headings };
}

function renderInline(text, ctx) {
  const stash = [];
  const keep = (html) => `\u0000${stash.push(html) - 1}\u0000`;
  let s = text;
  // Code spans first, so nothing inside them is touched.
  s = s.replace(/`([^`]+)`/g, (_, c) => keep(`<code>${escapeHtml(c)}</code>`));
  // Wiki links -> internal links.
  s = s.replace(WIKI_LINK_RE, (_, id, anchor = '', label) => {
    const target = ctx.resolve(id);
    if (!target) return keep(`<span class="broken-link" title="Unknown id">${escapeHtml(label || id)}</span>`);
    return keep(`<a class="wiki-link" data-id="${id}" href="${target.url}${anchor}">${escapeHtml(label || target.title)}</a>`);
  });
  s = escapeHtml(s);
  // The one raw HTML tag allowed in prose: <kbd>key</kbd>
  s = s.replace(/&lt;kbd&gt;(.+?)&lt;\/kbd&gt;/g, '<kbd>$1</kbd>');
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => keep(`<img src="${src}" alt="${alt}" loading="lazy">`));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const ext = /^https?:/.test(href) ? ' rel="noopener"' : '';
    return keep(`<a href="${href}"${ext}>${label}</a>`);
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  s = s.replace(/(^|\W)_([^_\s][^_]*)_(?=\W|$)/g, '$1<em>$2</em>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, n) => stash[Number(n)]);
}

const isBlockStart = (l) =>
  /^(#{1,6}\s|```|>|\s*[-*]\s|\s*\d+\.\s|\|)/.test(l) || /^-{3,}\s*$/.test(l);

function renderBlocks(lines, ctx, headings, usedIds) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    // Fenced code
    // ```html preview  -> live example (via ctx.preview) followed by its code
    const fence = line.match(/^```\s*([\w-]*)\s*(.*)$/);
    if (fence) {
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
      i++;
      const code = buf.join('\n');
      const lang = fence[1] ? ` class="language-${fence[1]}"` : '';
      const pre = `<pre><code${lang}>${escapeHtml(code)}</code></pre>`;
      const flags = fence[2].trim().split(/\s+/);
      if (fence[1] === 'html' && flags.includes('preview') && ctx.preview) {
        const height = Number((fence[2].match(/\bheight=(\d+)/) || [])[1]) || null;
        const title = fence[2].replace(/\bpreview\b|\bheight=\d+/g, '').trim().replace(/^["']|["']$/g, '');
        out.push(ctx.preview(code, { title, pre, height }));
      } else out.push(pre);
      continue;
    }

    // Heading with stable anchor
    const h = line.match(/^(#{1,6})\s+(.*?)\s*(?:\{#([a-z0-9-]+)\})?\s*$/);
    if (h) {
      const level = h[1].length;
      const inner = renderInline(h[2], ctx);
      let id = h[3] || slugify(h[2]);
      let n = 2;
      while (usedIds.has(id)) id = `${h[3] || slugify(h[2])}-${n++}`;
      usedIds.add(id);
      headings.push({ level, id, text: h[2].replace(WIKI_LINK_RE, (_, a, b, c) => c || a) });
      out.push(`<h${level} id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section">#</a>${inner}</h${level}>`);
      i++;
      continue;
    }

    if (/^-{3,}\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

    // Blockquote / callout
    if (line.startsWith('>')) {
      const buf = [];
      while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
      const callout = buf[0]?.match(/^\[!(NOTE|TIP|WARNING|CAUTION)\]\s*$/i);
      if (callout) {
        const kind = callout[1].toLowerCase();
        out.push(`<aside class="callout callout-${kind}"><p class="callout-title">${kind}</p>${renderBlocks(buf.slice(1), ctx, headings, usedIds)}</aside>`);
      } else {
        out.push(`<blockquote>${renderBlocks(buf, ctx, headings, usedIds)}</blockquote>`);
      }
      continue;
    }

    // Table
    if (line.startsWith('|') && /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] || '')) {
      const cells = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(cells(lines[i++]));
      out.push(`<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${renderInline(c, ctx)}</th>`).join('')}</tr></thead><tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c, ctx)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }

    // Lists (flat; task-list checkboxes supported)
    const listMatch = line.match(/^\s*([-*]|\d+\.)\s+/);
    if (listMatch) {
      const ordered = /\d/.test(listMatch[1]);
      const items = [];
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i]) && /\d/.test(lines[i].match(/^\s*([-*]|\d+\.)/)[1]) === ordered) {
        let item = lines[i++].replace(/^\s*([-*]|\d+\.)\s+/, '');
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.)\s+/.test(lines[i])) item += ' ' + lines[i++].trim();
        const task = item.match(/^\[( |x)\]\s+(.*)$/i);
        items.push(task
          ? `<li class="task"><input type="checkbox" disabled${task[1] !== ' ' ? ' checked' : ''}> ${renderInline(task[2], ctx)}</li>`
          : `<li>${renderInline(item, ctx)}</li>`);
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }

    // Paragraph
    const buf = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${renderInline(buf.join(' '), ctx)}</p>`);
  }
  return out.join('\n');
}
