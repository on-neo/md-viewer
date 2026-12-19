# Images

## A relative image

Paths are resolved against the document's own folder — through
`webview.asWebviewUri` in VS Code, and against the served path in the web app.
Click it to open the zoom overlay.

![Three-tier request path](assets/architecture.svg)

An image on its own line becomes a figure, and its alt text becomes the caption.

## Inline images

A palette ![swatches](assets/palette.svg) sits inline with the text, because it
shares its paragraph with other content.

## A missing image

A broken reference shows a placeholder naming the path instead of a torn-image icon.

![This file does not exist](assets/nope.png)

## A remote image

Absolute URLs are left untouched.

![SVG logo from Wikimedia](https://upload.wikimedia.org/wikipedia/commons/thumb/0/02/SVG_logo.svg/120px-SVG_logo.svg.png)

## A data URI

![A red dot](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAATklEQVR42mNkYPhfz0AEYBxVSF+FjEDcQIxCBgaG/0QpZGBg+E+UQgYGhv9EKWRgYPhPlEIGBob/RClkYGD4T5RCBgaG/0QpZGBg+A8AcGMV8cj5LhwAAAAASUVORK5CYII=)

Only the image types markdown-it trusts become images. `data:image/svg+xml` is
rejected on purpose — an SVG can carry script — so it is left as literal text:

![Not rendered](data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=)

## A linked image

[![Click through to the architecture](assets/palette.svg)](https://example.com)
