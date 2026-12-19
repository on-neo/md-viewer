// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import { createRequire } from 'node:module';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { defineConfig } from 'vite';

// This folder is an ES module, so the CommonJS helper cannot be imported directly.
const { bundledLicenses } = createRequire(import.meta.url)('../scripts/bundled-licenses.js');

export default defineConfig({
  plugins: [react(), bundledLicenses()],
  build: {
    lib: {
      entry: resolve(__dirname, 'index.ts'),
      name: 'MarkdownVisualViewerReact',
      formats: ['es', 'cjs'],
      fileName: format => `index.${format === 'es' ? 'js' : 'cjs'}`
    },
    rollupOptions: {
      // Mermaid stays external so consumers control that 3 MB dependency.
      external: ['react', 'react-dom', 'react/jsx-runtime', 'mermaid'],
      output: {
        globals: {
          react: 'React',
          'react-dom': 'ReactDOM',
          'react/jsx-runtime': 'jsxRuntime',
          mermaid: 'mermaid'
        }
      }
    },
    outDir: resolve(__dirname, 'dist'),
    emptyOutDir: true
  }
});
