---
title: Diagrams
renderer: mermaid + draw.io
---

# Diagrams

Both diagram kinds render offline. Mermaid is bundled with the viewer; draw.io uses
the vendored `viewer-static.min.js`.

## Mermaid

### Flowchart

```mermaid
flowchart LR
    A[Client] -->|HTTP| B(API Gateway)
    B --> C{Cached?}
    C -->|yes| D[Return cached]
    C -->|no| E[Query database]
    E --> F[Store in cache]
    F --> D
```

Note the `-->` arrows above: they are why diagram sources travel beside the HTML
rather than inside a `data-` attribute.

### Sequence

```mermaid
sequenceDiagram
    participant U as User
    participant V as Viewer
    participant M as Mermaid
    U->>V: open document.md
    V->>V: parse markdown
    V->>M: render diagram source
    M-->>V: svg
    V-->>U: rendered page
```

### State

```mermaid
stateDiagram-v2
    [*] --> Loading
    Loading --> Rendered: parse ok
    Loading --> Failed: parse error
    Failed --> Loading: edit source
    Rendered --> [*]
```

### Pie

```mermaid
pie title Bundle size
    "mermaid" : 2400
    "markdown-it" : 120
    "viewer code" : 60
```

### A diagram that does not parse

Broken diagrams show the error and keep the source, instead of blanking the page.

```mermaid
flowchart LR
    A --> ((((
```

## draw.io

### Inline `drawio` fence

```drawio
<mxfile host="app.diagrams.net">
  <diagram name="Flow" id="flow-1">
    <mxGraphModel dx="800" dy="500" grid="0" page="0" pageWidth="850" pageHeight="1100">
      <root>
        <mxCell id="0" />
        <mxCell id="1" parent="0" />
        <mxCell id="a" value="Parse" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
          <mxGeometry x="40" y="40" width="120" height="50" as="geometry" />
        </mxCell>
        <mxCell id="b" value="Sanitize" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
          <mxGeometry x="210" y="40" width="120" height="50" as="geometry" />
        </mxCell>
        <mxCell id="c" value="Render" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#ffe6cc;strokeColor=#d79b00;" vertex="1" parent="1">
          <mxGeometry x="380" y="40" width="120" height="50" as="geometry" />
        </mxCell>
        <mxCell id="e1" style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;" edge="1" parent="1" source="a" target="b">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
        <mxCell id="e2" style="edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;" edge="1" parent="1" source="b" target="c">
          <mxGeometry relative="1" as="geometry" />
        </mxCell>
      </root>
    </mxGraphModel>
  </diagram>
</mxfile>
```

### Referenced `.drawio` file

The extension reads this file from disk. In the web app it shows a placeholder,
because a browser page cannot read a sibling file.

![System architecture](assets/system.drawio)

### Plain XML stays a code block

An `xml` fence is only treated as a diagram when it actually holds an `mxfile`.

```xml
<note>
  <to>reader</to>
  <body>This is highlighted, not drawn.</body>
</note>
```
