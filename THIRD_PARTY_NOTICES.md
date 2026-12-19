# Third-party notices

Copyright 2026 Changgyu Oh

Markdown Visual Viewer is licensed under the Apache License 2.0 (see `LICENSE`). It contains the
following third-party work.

## JSON Schema Viewer

- Source: <https://github.com/miman/json-schema-viewer>
- Extension: <https://marketplace.visualstudio.com/items?itemName=Miman.json-schema-viewer>
- License: Apache License 2.0

Parts of this project are adapted from JSON Schema Viewer: chiefly the stylesheet, the tree layout
used by the Outline view, the VS Code panel and the build scripts. Each adapted file says so at the
top. They have been modified to display Markdown documents instead of JSON schemas.

This project is not affiliated with or endorsed by the authors of JSON Schema Viewer.

## draw.io viewer

- Source: <https://github.com/jgraph/drawio>
- License: Apache License 2.0 (see `vendor/drawio/LICENSE`)

`viewer-static.min.js` is distributed unmodified.

## npm packages

Each build writes the licenses of the packages it bundles next to its output:
`out/**/*.LICENSES.txt` for the VS Code extension and `THIRD_PARTY_LICENSES.txt` for the web app and
the reusable package.
