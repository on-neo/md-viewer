---
title: Kitchen sink
author: md-viewer
tags: [demo, reference]
---

# Kitchen sink

Every element the viewer renders, in one document. Front matter above is shown in
the collapsed panel at the top rather than parsed as YAML.

## Text

Normal text, **bold**, *italic*, ***both***, ~~struck through~~, `inline code`,
and a [link to draw.io](https://www.drawio.com). Press <kbd>Shift</kbd>+<kbd>Alt</kbd>+<kbd>M</kbd>
to open this panel in VS Code.

Autolinked bare URLs work too: https://example.com/docs

A line ending in two spaces  
breaks without starting a new paragraph.

> A block quote.
>
> With a second paragraph and a nested quote:
>
> > deeper still.

---

## Headings

### Level 3

#### Level 4

##### Level 5

###### Level 6

## Lists

- Unordered item
- Another item
  - Nested item
    - Deeper item
- Item with a paragraph

  This paragraph belongs to the item above.

1. First
2. Second
   1. Second a
   2. Second b
3. Third

### Task list

- [x] Parse Markdown
- [x] Render tables
- [x] Render Mermaid
- [x] Render draw.io
- [ ] Rest

### Definition-style list

Term
: Markdown has no definition lists in CommonMark, so this renders as a paragraph.

## Code

Fenced blocks get a language badge and a copy button.

```ts
export function greet(name: string): string {
  // A comment, a string and a number walk into a block.
  const times = 3;
  return `Hello, ${name}!`.repeat(times);
}
```

```python
@dataclass
class Point:
    x: float = 0.0
    y: float = 0.0

    def length(self) -> float:
        return (self.x ** 2 + self.y ** 2) ** 0.5
```

```bash
npm install
npm run prepare:assets
npm run standalone:dev   # http://localhost:5173
```

```sql
SELECT name, COUNT(*) AS total
FROM documents
WHERE created_at > NOW() - INTERVAL '7 days'
GROUP BY name
ORDER BY total DESC
LIMIT 10;
```

```diff
--- a/web/markdownCore.ts
+++ b/web/markdownCore.ts
@@ -1,4 +1,5 @@
-import MarkdownIt from 'markdown-it';
+import MarkdownItConstructor, { type MarkdownIt } from 'markdown-it';
 import anchorPlugin from 'markdown-it-anchor';
```

A block with no language stays plain:

```
no language, no highlighting
  indentation preserved
```

## Table

| Input | How |
| --- | --- |
| Paste | **Paste Markdown** → paste text → **Render** |
| File | **Open file…**, or drop a `.md` file on the page |
| URL | **Fetch URL**, or open `?url=…` |

## Image

![Three-tier request path](assets/architecture.svg)

## Mermaid

```mermaid
flowchart TD
    Start[Open .md] --> Parse[markdown-it]
    Parse --> Clean[DOMPurify]
    Clean --> View{View}
    View -->|Preview| Render[Rendered page]
    View -->|Outline| Graph[Heading graph]
```

## draw.io

```drawio
<mxfile host="app.diagrams.net">
  <diagram name="Pipeline" id="p1">
    <mxGraphModel dx="700" dy="400" grid="0" page="0" pageWidth="850" pageHeight="1100">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
        <mxCell id="a" value="Markdown" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="130" height="50" as="geometry" />
        </mxCell>
        <mxCell id="b" value="Viewer" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
          <mxGeometry x="230" y="40" width="130" height="50" as="geometry" />
        </mxCell>
        <mxCell id="e" style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;" edge="1" parent="1" source="a" target="b">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

## HTML

Raw HTML is sanitized, so benign markup survives and script does not.

<div align="center">
  <strong>Centred bold text from raw HTML.</strong>
</div>

<details>
  <summary>A collapsed section</summary>

  Content inside a `details` element.

</details>

## Footnotes

Markdown has footnotes[^1], and they collect at the end of the document[^note].

[^1]: The first footnote.
[^note]: Named footnotes work too.
