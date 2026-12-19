// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { defineConfig } from 'vite';
import { bundledLicenses } from '../scripts/bundled-licenses';

export default defineConfig({
  root: path.resolve(__dirname),
  plugins: [react(), bundledLicenses()],
  build: {
    outDir: path.resolve(__dirname, '..', 'standalone-dist'),
    emptyOutDir: true
  }
});
