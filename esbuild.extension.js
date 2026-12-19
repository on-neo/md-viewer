// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
const esbuild = require('esbuild');
const { writeBundledLicenses } = require('./scripts/bundled-licenses');

const watch = process.argv.includes('--watch');

const buildOptions = {
  entryPoints: ['src/extension.ts'],
  bundle: true,
  outfile: 'out/extension.js',
  external: ['vscode'],
  format: 'cjs',
  platform: 'node',
  target: 'node18',
  sourcemap: true,
  metafile: true,
  minify: false
};

if (watch) {
  esbuild.context(buildOptions).then(ctx => {
    ctx.watch();
    console.log('Watching extension bundle...');
  });
} else {
  esbuild
    .build(buildOptions)
    .then(result => {
      writeBundledLicenses(result, buildOptions);
      console.log('Extension bundled successfully');
    })
    .catch(e => {
      console.error('Extension bundling failed:', e);
      process.exit(1);
    });
}
