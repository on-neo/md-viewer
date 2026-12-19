// Adapted from JSON Schema Viewer (https://github.com/miman/json-schema-viewer), Apache-2.0.
// Modified to display Markdown; see THIRD_PARTY_NOTICES.md.
import { useEffect, useMemo, useRef } from 'react';
import type { DrawioOptions } from '../diagrams/drawioRender';
import { ensureMarkdownViewerStyles } from '../styles/ensureStyles';
import { renderMarkdownInto, type MarkdownViewMode } from '../viewerDom';

export type MarkdownViewerProps = {
  /** Raw Markdown source to display. */
  markdown: string;
  /** Title shown in the header, typically the file name. */
  title?: string;
  /** View shown on first render. */
  initialView?: MarkdownViewMode;
  /** Maps a document-relative resource path to a loadable URL. */
  resolveResourceUri?: (src: string) => string | undefined;
  /** Contents of referenced `.drawio` files, keyed by their path. */
  drawioFiles?: Record<string, string>;
  /** Where to find the vendored draw.io viewer script. */
  drawio?: DrawioOptions;
  className?: string;
};

/** React wrapper around the DOM renderer. */
export function MarkdownViewer(props: MarkdownViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const firstRenderRef = useRef(true);

  const options = useMemo(
    () => ({
      markdown: props.markdown,
      title: props.title,
      resolveResourceUri: props.resolveResourceUri,
      drawioFiles: props.drawioFiles,
      drawio: props.drawio
    }),
    [props.markdown, props.title, props.resolveResourceUri, props.drawioFiles, props.drawio]
  );

  useEffect(() => {
    ensureMarkdownViewerStyles();
    if (!containerRef.current) {
      return;
    }

    // Only force a view on the first render; later renders keep whichever view
    // the user selected (the renderer tracks it on the container).
    const initialView: MarkdownViewMode | undefined = firstRenderRef.current
      ? props.initialView ?? 'preview'
      : undefined;
    firstRenderRef.current = false;

    renderMarkdownInto(containerRef.current, { ...options, initialView });
    // props.initialView is intentionally read only on the first render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  return <div ref={containerRef} className={props.className} />;
}
