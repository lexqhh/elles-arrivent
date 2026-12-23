// Assemble histoire.js. Usage : node construire.mjs <dossier contenant node_modules>
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs';
const outils = path.resolve(process.argv[2] || '.'), { build } = createRequire(path.join(outils, 'x.js'))('esbuild');
await build({ entryPoints: ['src/histoire.js'], outfile: 'histoire.js', bundle: true, minify: true, format: 'esm', target: 'safari17', nodePaths: [path.join(outils, 'node_modules')], define: { CONTOUR: fs.readFileSync('src/contour.json', 'utf8') }, logLevel: 'error' });
