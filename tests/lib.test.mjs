import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { parseYamlSubset, renderMarkdown, findWikiLinks } from '../engine/lib.mjs';

test('frontmatter subset: scalars, lists and maps', () => {
  const d = parseYamlSubset([
    'title: "A: quoted"', 'order: 3', 'draft: false', 'tags: [a, "b c"]',
    'related:', '  - x', '  - y', 'specs:', '  Flash: 4 MB', '  "Odd: key": 1',
  ].join('\n'));
  assert.deepEqual(d, { title: 'A: quoted', order: 3, draft: false, tags: ['a', 'b c'], related: ['x', 'y'], specs: { Flash: '4 MB', 'Odd: key': 1 } });
});

test('wiki links resolve, keep anchors and labels', () => {
  const ctx = { resolve: (id) => (id === 'known' ? { url: '../known/', title: 'Known' } : null) };
  const { html } = renderMarkdown('See [[known]], [[known#specs|the specs]] and [[missing]].', ctx);
  assert.match(html, /href="\.\.\/known\/">Known<\/a>/);
  assert.match(html, /href="\.\.\/known\/#specs">the specs<\/a>/);
  assert.match(html, /class="broken-link"/);
  assert.deepEqual(findWikiLinks('[[a]] [[b#c|d]] [[a]]'), ['a', 'b']);
});

test('headings get stable, unique anchors', () => {
  const { headings } = renderMarkdown('## Steps {#steps}\n## Notes\n## Notes', { resolve: () => null });
  assert.deepEqual(headings.map((h) => h.id), ['steps', 'notes', 'notes-2']);
});

test('build succeeds and writes HTML, data, robots.txt and llms.txt', () => {
  execFileSync('node', ['bin/knowledge.mjs', 'build'], { env: { ...process.env, OUT_DIR: 'dist-test' } });
  try {
    const index = JSON.parse(fs.readFileSync('dist-test/data/index.json', 'utf8'));
    assert.ok(index.resources.length > 0);
    for (const r of index.resources) {
      assert.ok(fs.existsSync(`dist-test/${r.section}/${r.id}/index.html`), r.id);
      assert.ok(fs.existsSync(`dist-test/data/resources/${r.id}.json`), r.id);
      assert.ok(fs.existsSync(`dist-test/id/${r.id}/index.html`), r.id);
    }
    assert.match(fs.readFileSync('dist-test/robots.txt', 'utf8'), /Allow: \/data\//);
    assert.ok(fs.existsSync('dist-test/llms.txt'));
    const home = fs.readFileSync('dist-test/index.html', 'utf8');
    assert.ok(home.indexOf("localStorage.getItem('wiki:theme')") < home.indexOf('assets/style.css'), 'theme boot script runs before the stylesheet');
    for (const v of ['light', 'dark', 'system']) assert.match(home, new RegExp(`name="theme" value="${v}"`));
  } finally {
    fs.rmSync('dist-test', { recursive: true, force: true });
  }
});

test('config labels and plugin hooks reach the output', async () => {
  const { build } = await import('../engine/build.mjs');
  const plugin = {
    knownKeys: ['pages'],
    loadResource(r) { r.extraLinks = r.id === 'multimeter' ? ['resistor-10k'] : []; },
    record: (r) => ({ shout: r.id.toUpperCase() }),
    eyebrow: () => '<span class="hooked">hooked</span>',
  };
  await build({ root: '.', outDir: 'dist-test-hooks', config: { labels: ['thing', 'things'], plugins: [plugin] } });
  try {
    const m = JSON.parse(fs.readFileSync('dist-test-hooks/data/resources/multimeter.json', 'utf8'));
    assert.equal(m.shout, 'MULTIMETER');
    assert.ok(m.links.includes('resistor-10k'));
    assert.match(fs.readFileSync('dist-test-hooks/index.html', 'utf8'), /placeholder="Filter things"/);
    assert.match(fs.readFileSync('dist-test-hooks/tools/multimeter/index.html', 'utf8'), /class="hooked"/);
  } finally {
    fs.rmSync('dist-test-hooks', { recursive: true, force: true });
  }
});

test('headScript hook is inlined in <head> before the stylesheet', async () => {
  const { build } = await import('../engine/build.mjs');
  await build({ root: '.', outDir: 'dist-test-head', config: { headScript: () => 'window.__early=1' } });
  try {
    const home = fs.readFileSync('dist-test-head/index.html', 'utf8');
    const at = home.indexOf('<script>window.__early=1</script>');
    assert.ok(at > -1 && at < home.indexOf('assets/style.css'));
  } finally {
    fs.rmSync('dist-test-head', { recursive: true, force: true });
  }
});
