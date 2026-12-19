/**
 * Minimal declarations for the two markdown-it plugins that ship without types.
 * Both are plain `(md, options) => void` plugins.
 */
declare module 'markdown-it-task-lists' {
  import type { MarkdownIt } from 'markdown-it';

  type TaskListOptions = {
    /** Render the checkboxes as enabled rather than disabled. */
    enabled?: boolean;
    /** Wrap each item's text in a <label>. */
    label?: boolean;
    labelAfter?: boolean;
  };

  const taskLists: (md: MarkdownIt, options?: TaskListOptions) => void;
  export default taskLists;
}

declare module 'markdown-it-footnote' {
  import type { MarkdownIt } from 'markdown-it';

  const footnote: (md: MarkdownIt) => void;
  export default footnote;
}
