import diagrams from '../../examples/diagrams.md?raw';
import images from '../../examples/images.md?raw';
import kitchenSink from '../../examples/kitchen-sink.md?raw';
import tables from '../../examples/tables.md?raw';

export type Sample = {
  id: string;
  label: string;
  fileName: string;
  markdown: string;
};

/** Markdown documents bundled with the app for demos and manual testing. */
export const SAMPLES: Sample[] = [
  { id: 'kitchen-sink', label: 'Kitchen sink', fileName: 'kitchen-sink.md', markdown: kitchenSink },
  { id: 'tables', label: 'Tables', fileName: 'tables.md', markdown: tables },
  { id: 'diagrams', label: 'Diagrams', fileName: 'diagrams.md', markdown: diagrams },
  { id: 'images', label: 'Images', fileName: 'images.md', markdown: images }
];
