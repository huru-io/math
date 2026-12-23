// Bundle main.js, the scenes and three.js into ../scene.js. Same inputs, same bytes.
import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const here = fileURLToPath(new URL('.', import.meta.url));
const license = readFileSync(here + 'three-LICENSE', 'utf8').trim();
// A workshop gets its own scene by adding scenes/<catalog id>.js. Nothing else refers to it.
const ids = readdirSync(here + 'scenes').filter(name => /^[a-z0-9-]+\.js$/.test(name)).map(name => name.slice(0, -3)).sort();
const scenes = {
  name: 'scenes',
  setup(bundle) {
    bundle.onResolve({filter: /^scenes$/}, () => ({path: 'scenes', namespace: 'scenes'}));
    bundle.onLoad({filter: /.*/, namespace: 'scenes'}, () => ({
      resolveDir: here,
      contents: ids.map((id, i) => `import s${i} from './scenes/${id}.js';`).join('\n')
        + `\nexport default {${ids.map((id, i) => `'${id}': s${i}`).join(', ')}};`,
    }));
  },
};
await build({
  entryPoints: [here + 'main.js'],
  outfile: process.env.SCENE_OUT || fileURLToPath(new URL('../scene.js', import.meta.url)),
  bundle: true, minify: true, format: 'iife', target: 'es2020', charset: 'ascii',
  legalComments: 'none', banner: {js: `/*! three.js\n${license}\n*/`},
  define: {DEBUG: String(process.env.SCENE_DEBUG === '1')},
  plugins: [scenes], logLevel: 'warning',
});
