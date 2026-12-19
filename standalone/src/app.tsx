import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { MarkdownViewer } from '../../web/react';
import { SAMPLES } from './samples';

type Doc = {
  title: string;
  markdown: string;
  /** Base URL that relative resources resolve against, when one is known. */
  base?: string;
};

type Panel = 'paste' | 'url' | null;

const MAX_FILE_BYTES = 25 * 1024 * 1024;

/** Where `prepare:assets` puts the vendored draw.io viewer. */
const DRAWIO_SCRIPT_URI = '/vendor/viewer-static.min.js';

const MARKDOWN_EXTENSION = /\.(?:md|markdown|mdown|mkd|mdx)$/i;
const IMAGE_EXTENSION = /\.(?:png|jpe?g|gif|webp|avif|svg|bmp|ico)$/i;

function getUrlFromQuery(): string | null {
  return new URLSearchParams(window.location.search).get('url');
}

export function App() {
  const [doc, setDoc] = useState<Doc>({
    title: SAMPLES[0].fileName,
    markdown: SAMPLES[0].markdown
  });
  const [panel, setPanel] = useState<Panel>(null);
  const [pasteText, setPasteText] = useState('');
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  /** Object URLs for images dropped alongside the document. */
  const [blobUrls, setBlobUrls] = useState<Record<string, string>>({});
  /** Contents of `.drawio` files dropped alongside the document. */
  const [drawioFiles, setDrawioFiles] = useState<Record<string, string>>({});

  const dragDepth = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pastePanelId = useId();
  const urlPanelId = useId();
  const pasteFieldId = useId();
  const urlFieldId = useId();

  const show = useCallback((title: string, markdown: string, base?: string) => {
    setDoc({ title, markdown, base });
    setError(null);
    setStatus(`Loaded ${title}`);
  }, []);

  /** Reads a dropped or chosen set of files: one document plus its resources. */
  const loadFiles = useCallback(
    async (files: File[]) => {
      const documentFile =
        files.find(file => MARKDOWN_EXTENSION.test(file.name)) ??
        (files.length === 1 ? files[0] : undefined);

      if (!documentFile) {
        setError('Drop a .md file (images and .drawio files may come with it).');
        setStatus(null);
        return;
      }
      if (documentFile.size > MAX_FILE_BYTES) {
        setError(`${documentFile.name} is larger than 25 MB`);
        setStatus(null);
        return;
      }

      setStatus(`Reading ${documentFile.name}…`);
      try {
        // Side files let relative references in the document resolve.
        const images: Record<string, string> = {};
        const diagrams: Record<string, string> = {};
        for (const file of files) {
          if (file === documentFile) {
            continue;
          }
          if (IMAGE_EXTENSION.test(file.name)) {
            images[file.name] = URL.createObjectURL(file);
          } else if (/\.drawio$/i.test(file.name)) {
            diagrams[file.name] = await file.text();
          }
        }

        setBlobUrls(previous => {
          Object.values(previous).forEach(URL.revokeObjectURL);
          return images;
        });
        setDrawioFiles(diagrams);
        show(documentFile.name, await documentFile.text());
      } catch (e) {
        setError(`Could not read ${documentFile.name}: ${e instanceof Error ? e.message : String(e)}`);
        setStatus(null);
      }
    },
    [show]
  );

  const loadUrl = useCallback(
    async (target: string) => {
      const trimmed = target.trim();
      if (!trimmed) {
        setError('Enter a URL to load');
        return;
      }
      setStatus(`Fetching ${trimmed}…`);
      try {
        const response = await fetch(trimmed);
        if (!response.ok) {
          throw new Error(`${response.status} ${response.statusText}`);
        }
        setBlobUrls({});
        setDrawioFiles({});
        // Relative images in a fetched document resolve against its own URL.
        // `new URL` needs an absolute base, so a relative target such as
        // `/docs/readme.md` is resolved against the page first.
        const base = new URL(trimmed, window.location.href).toString();
        show(trimmed, await response.text(), base);
      } catch (e) {
        setError(`Could not fetch ${trimmed}: ${e instanceof Error ? e.message : String(e)}`);
        setStatus(null);
      }
    },
    [show]
  );

  const showSample = useCallback(
    (sample: (typeof SAMPLES)[number]) => {
      setBlobUrls({});
      setDrawioFiles({});
      // Sample assets are served from /assets, which is also where their
      // relative `assets/...` paths point, so no base is needed.
      show(sample.fileName, sample.markdown);
    },
    [show]
  );

  const resolveResourceUri = useCallback(
    (src: string): string | undefined => {
      const key = src.replace(/^\.\//, '');
      const fileName = key.split('/').pop() ?? key;
      // A dropped image is matched by name, since a browser drop has no paths.
      const blob = blobUrls[key] ?? blobUrls[fileName];
      if (blob) {
        return blob;
      }
      if (doc.base) {
        try {
          return new URL(src, doc.base).toString();
        } catch {
          return undefined;
        }
      }
      return undefined;
    },
    [blobUrls, doc.base]
  );

  const resolvedDrawioFiles = useMemo(() => {
    // Documents reference `assets/system.drawio` while a drop only knows
    // `system.drawio`; expose both spellings.
    const map: Record<string, string> = { ...drawioFiles };
    for (const [name, xml] of Object.entries(drawioFiles)) {
      map[`assets/${name}`] = xml;
      map[`./${name}`] = xml;
    }
    return map;
  }, [drawioFiles]);

  const drawioOptions = useMemo(() => ({ scriptUri: DRAWIO_SCRIPT_URI }), []);

  // ?url=... loads a document on first paint.
  useEffect(() => {
    const queryUrl = getUrlFromQuery();
    if (queryUrl) {
      setUrl(queryUrl);
      void loadUrl(queryUrl);
    }
  }, [loadUrl]);

  // Release object URLs when the app goes away.
  useEffect(
    () => () => {
      Object.values(blobUrls).forEach(URL.revokeObjectURL);
    },
    [blobUrls]
  );

  // Drag and drop anywhere in the window.
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) {
        return;
      }
      dragDepth.current++;
      setIsDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }
    };
    const onDragLeave = () => {
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) {
        setIsDragging(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      const files = Array.from(e.dataTransfer?.files ?? []);
      if (files.length === 0) {
        return;
      }
      e.preventDefault();
      dragDepth.current = 0;
      setIsDragging(false);
      void loadFiles(files);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [loadFiles]);

  const togglePanel = (next: Exclude<Panel, null>) => {
    setPanel(current => (current === next ? null : next));
  };

  return (
    <div className="app">
      <header className="app-bar">
        <h1 className="app-title">Markdown Visual Viewer</h1>

        <div className="app-actions">
          <button
            type="button"
            className={panel === 'paste' ? 'toolbar-btn active' : 'toolbar-btn'}
            aria-expanded={panel === 'paste'}
            aria-controls={pastePanelId}
            onClick={() => togglePanel('paste')}
          >
            Paste Markdown
          </button>

          <button type="button" className="toolbar-btn" onClick={() => fileInputRef.current?.click()}>
            Open file…
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".md,.markdown,.mdown,.mkd,.mdx,.drawio,image/*,text/markdown"
            className="visually-hidden"
            aria-label="Open a Markdown file"
            onChange={e => {
              const files = Array.from(e.target.files ?? []);
              if (files.length > 0) {
                void loadFiles(files);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            className={panel === 'url' ? 'toolbar-btn active' : 'toolbar-btn'}
            aria-expanded={panel === 'url'}
            aria-controls={urlPanelId}
            onClick={() => togglePanel('url')}
          >
            Fetch URL
          </button>

          <span className="toolbar-divider" aria-hidden="true" />

          <span className="toolbar-group-label">Samples:</span>
          {SAMPLES.map(sample => (
            <button key={sample.id} type="button" className="toolbar-btn" onClick={() => showSample(sample)}>
              {sample.label}
            </button>
          ))}
        </div>
      </header>

      {panel === 'paste' && (
        <form
          id={pastePanelId}
          className="input-panel"
          onSubmit={e => {
            e.preventDefault();
            setBlobUrls({});
            setDrawioFiles({});
            show('pasted Markdown', pasteText);
            setPanel(null);
          }}
        >
          <label className="input-label" htmlFor={pasteFieldId}>
            Paste Markdown text
          </label>
          <textarea
            id={pasteFieldId}
            name="markdown"
            className="paste-area"
            rows={10}
            spellCheck={false}
            value={pasteText}
            placeholder={'# Title\n\n| a | b |\n| - | - |\n| 1 | 2 |'}
            onChange={e => setPasteText(e.target.value)}
          />
          <div className="input-panel-actions">
            <button type="submit" className="toolbar-btn primary">
              Render Markdown
            </button>
            <button type="button" className="toolbar-btn" onClick={() => setPasteText('')}>
              Clear
            </button>
          </div>
        </form>
      )}

      {panel === 'url' && (
        <form
          id={urlPanelId}
          className="input-panel"
          onSubmit={e => {
            e.preventDefault();
            void loadUrl(url);
          }}
        >
          <label className="input-label" htmlFor={urlFieldId}>
            Markdown URL
          </label>
          <div className="input-panel-actions">
            <input
              id={urlFieldId}
              name="url"
              type="url"
              className="url-input"
              placeholder="https://raw.githubusercontent.com/user/repo/main/README.md"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={url}
              onChange={e => setUrl(e.target.value)}
            />
            <button type="submit" className="toolbar-btn primary">
              Fetch
            </button>
          </div>
          <p className="input-hint">The server must allow cross-origin requests (CORS).</p>
        </form>
      )}

      <div className="app-status" role="status" aria-live="polite">
        {error ? <span className="app-error">{error}</span> : status}
      </div>

      <MarkdownViewer
        markdown={doc.markdown}
        title={doc.title}
        resolveResourceUri={resolveResourceUri}
        drawioFiles={resolvedDrawioFiles}
        drawio={drawioOptions}
      />

      {isDragging && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-overlay-text">Drop a .md file — add its images to see them too</div>
        </div>
      )}
    </div>
  );
}
