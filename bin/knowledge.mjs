#!/usr/bin/env node
// knowledge build | serve [port] | dev [port]   (run from the site's root folder)
import path from 'node:path';
import { build, BuildError } from '../engine/build.mjs';
import { serve } from '../engine/serve.mjs';

const [cmd = 'build', arg] = process.argv.slice(2);
const root = process.cwd();
const outDir = process.env.OUT_DIR || 'dist';
const port = Number(arg || process.env.PORT || 4321);

async function runBuild() {
  try {
    const r = await build({ root, outDir });
    console.log(`Built ${r.resources} resources in ${r.sections} sections -> ${path.relative(root, r.out)}/`);
  } catch (e) {
    if (!(e instanceof BuildError)) throw e;
    console.error(e.message);
    process.exit(1);
  }
}

if (cmd === 'build') await runBuild();
else if (cmd === 'serve') serve({ dir: path.join(root, outDir), port });
else if (cmd === 'dev') { await runBuild(); serve({ dir: path.join(root, outDir), port }); }
else { console.error('Usage: knowledge build | serve [port] | dev [port]'); process.exit(1); }
