// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
const esbuild = require('esbuild');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { writeBundledLicenses } = require('./scripts/bundled-licenses');

const watch = process.argv.includes('--watch');

const VENDOR_SRC = path.join(__dirname, 'vendor', 'drawio', 'viewer-static.min.js');
const VENDOR_OUT = path.join(__dirname, 'out', 'vendor', 'viewer-static.min.js');

/**
 * Copies the vendored draw.io viewer next to the webview bundle. It is served as
 * a static asset through `asWebviewUri`, never bundled, because it is a 1.5 MB
 * pre-minified UMD blob that esbuild would only make larger.
 */
function copyDrawioViewer() {
  if (!fs.existsSync(VENDOR_SRC)) {
    console.error(`Missing ${path.relative(__dirname, VENDOR_SRC)} - run "npm run prepare:assets" first.`);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(VENDOR_OUT), { recursive: true });
  fs.copyFileSync(VENDOR_SRC, VENDOR_OUT);
  console.log(`Copied draw.io viewer -> ${path.relative(__dirname, VENDOR_OUT)}`);
}

const buildOptions = {
  absWorkingDir: os.tmpdir(),
  entryPoints: [path.join(__dirname, 'src', 'webview', 'webviewMain.ts')],
  bundle: true,
  outfile: path.join(__dirname, 'out', 'webview', 'webview.bundle.js'),
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  sourcemap: true,
  metafile: true,
  // Mermaid is large; minifying keeps the packaged .vsix to a reasonable size.
  minify: true,
  logOverride: {
    // Mermaid ships sourcemap comments for files it does not publish.
    'missing-source-map': 'silent'
  }
};

copyDrawioViewer();

if (watch) {
  esbuild.context(buildOptions).then(ctx => {
    ctx.watch();
    console.log('Watching webview bundle...');
  });
} else {
  esbuild
    .build(buildOptions)
    .then(result => {
      writeBundledLicenses(result, buildOptions);
      const { size } = fs.statSync(buildOptions.outfile);
      console.log(`Webview bundled successfully (${(size / 1024 / 1024).toFixed(1)} MB)`);
    })
    .catch(e => {
      console.error('Webview bundling failed:', e);
      process.exit(1);
    });
}
