/**
 * Prepares the static assets both front ends need:
 *
 *  1. Downloads draw.io's self-contained viewer into `vendor/drawio/` once, so
 *     diagrams render with no network access at view time. `viewer-static.min.js`
 *     is the offline build: it registers a global `GraphViewer` that renders
 *     `div.mxgraph` elements. It is Apache-2.0 licensed (jgraph/drawio).
 *  2. Copies that viewer to `standalone/public/vendor/`, where Vite serves it.
 *  3. Copies `examples/assets/` to `standalone/public/assets/`, so the sample
 *     documents' relative image paths resolve in the web app exactly as they do
 *     on disk for the VS Code extension.
 *
 * Run with: npm run prepare:assets
 */
import { createHash } from 'node:crypto';
import { copyFile, cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VENDOR_DIR = join(ROOT, 'vendor', 'drawio');
const VIEWER_PATH = join(VENDOR_DIR, 'viewer-static.min.js');
const LICENSE_PATH = join(VENDOR_DIR, 'LICENSE');
const STANDALONE_COPY = join(ROOT, 'standalone', 'public', 'vendor', 'viewer-static.min.js');
const EXAMPLE_ASSETS = join(ROOT, 'examples', 'assets');
const PUBLIC_ASSETS = join(ROOT, 'standalone', 'public', 'assets');

const VIEWER_URL = 'https://viewer.diagrams.net/js/viewer-static.min.js';
const LICENSE_URL = 'https://raw.githubusercontent.com/jgraph/drawio/dev/LICENSE';

/** The viewer must at least define GraphViewer, or we downloaded the wrong thing. */
function assertLooksLikeViewer(text) {
  if (text.length < 100_000 || !text.includes('GraphViewer')) {
    throw new Error(
      `Downloaded file does not look like the draw.io viewer (${text.length} bytes, GraphViewer ${text.includes('GraphViewer') ? 'found' : 'missing'})`
    );
  }
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} -> ${response.status} ${response.statusText}`);
  }
  return response.text();
}

async function alreadyVendored() {
  try {
    const text = await readFile(VIEWER_PATH, 'utf8');
    assertLooksLikeViewer(text);
    return text;
  } catch {
    return null;
  }
}

async function main() {
  await mkdir(VENDOR_DIR, { recursive: true });

  let viewer = await alreadyVendored();
  if (viewer) {
    console.log(`draw.io viewer already vendored at ${relative(ROOT, VIEWER_PATH)}`);
  } else {
    console.log(`Downloading ${VIEWER_URL} ...`);
    viewer = await download(VIEWER_URL);
    assertLooksLikeViewer(viewer);
    await writeFile(VIEWER_PATH, viewer, 'utf8');

    const license = await download(LICENSE_URL).catch(() => null);
    await writeFile(
      LICENSE_PATH,
      license ?? 'draw.io (jgraph/drawio) is licensed under Apache-2.0.\nSee https://github.com/jgraph/drawio/blob/dev/LICENSE\n',
      'utf8'
    );

    const sha = createHash('sha256').update(viewer).digest('hex');
    console.log(`Wrote ${relative(ROOT, VIEWER_PATH)} (${(viewer.length / 1024).toFixed(0)} KB)`);
    console.log(`sha256 ${sha}`);
  }

  // The Vite app serves the viewer from public/.
  await mkdir(dirname(STANDALONE_COPY), { recursive: true });
  await writeFile(STANDALONE_COPY, viewer, 'utf8');
  await copyFile(LICENSE_PATH, join(dirname(STANDALONE_COPY), 'viewer-static.LICENSE.txt'));
  console.log(`Copied -> ${relative(ROOT, STANDALONE_COPY)}`);

  // Sample images, so `![x](assets/y.svg)` resolves in the web app too.
  await cp(EXAMPLE_ASSETS, PUBLIC_ASSETS, { recursive: true }).then(
    () => console.log(`Copied example assets -> ${relative(ROOT, PUBLIC_ASSETS)}`),
    e => console.warn(`Skipped example assets: ${e.message}`)
  );
}

main().catch(e => {
  console.error(`prepare:assets failed: ${e.message}`);
  process.exit(1);
});
