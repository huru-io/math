// Bundle main.js and three.js into ../scene.js. Same inputs, same bytes.
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const license = readFileSync(new URL('three-LICENSE', import.meta.url), 'utf8').trim();
await build({
  entryPoints: [new URL('main.js', import.meta.url).pathname],
  outfile: process.env.SCENE_OUT || new URL('../scene.js', import.meta.url).pathname,
  bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'ascii',
  legalComments: 'none', banner: {js: `/*! three.js\n${license}\n*/`},
  define: {DEBUG: String(process.env.SCENE_DEBUG === '1')},
  logLevel: 'warning',
});
