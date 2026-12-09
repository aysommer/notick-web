export interface IconProps {
  name: string;
  class?: string;
  size?: number;
}

/**
 * Minimal inline icon set (Feather-style paths). Extends in later stages
 * as the UI needs more glyphs.
 */
const PATHS: Record<string, string> = {
  'panel-left': 'M3 3h18v18H3V3m6 0v18', // simplified sidebar toggle
  'log-out': 'M10 17v4H4V3h6v4m4 1 4 4-4 4m-6-4h10',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z',
  palette:
    'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1 1 0 0 1 .5-1.8H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5ZM7.5 10h.01M10 6.8h.01m4.2.2h.01m3.3 2.8h.01',
  tag: 'M20 13a2 2 0 0 1 0 3l-4 4a2 2 0 0 1-3 0L4 11V4h7zM8 8h.01',
  trash: 'M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7',
  edit: 'M12 20h9M16 4l4 4L9 19l-5 1 1-5L16 4Z',
  'chevron-right': 'm9 6 6 6-6 6',
  'arrow-up': 'M12 19V5m-6 6 6-6 6 6',
  'arrow-down': 'M12 5v14m-6-6 6 6 6-6',
  indent: 'M12 5h9m-9 7h9m-9 7h9M4 8l4 4-4 4',
  outdent: 'M12 5h9m-9 7h9m-9 7h9M8 8l-4 4 4 4',
  move: 'M3 12h18M12 3v18m-3-15 3-3 3 3m-9 3-3 3 3 3m9 3-3 3-3-3m9-9 3 3-3 3',
  smile: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 14c2 3 6 3 8 0M9 10h.01M15 10h.01',
  restore: 'M3 12a9 9 0 1 1 3 7M3 4v8h8',
  link: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
  copy: 'M8 16H4V3h12v4M8 7h12v14H8z',
  template: 'M3 4h18v16H3zM3 9h18M8 13h8m-8 3h5',
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  check: 'm4 12 5 5L20 6',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  plus: 'M12 5v14M5 12h14',
  type: 'M5 6V4h14v2M12 4v16m-3 0h6',
  'heading-1': 'M3 5v14m9-14v14M3 12h9m4 2 2-2v7',
  'heading-2': 'M3 5v14m9-14v14M3 12h9m4 2a2 2 0 1 1 3.4 1.4L16 19h4',
  'heading-3': 'M3 5v14m9-14v14M3 12h9m4 0h4l-2.5 3H18a2 2 0 1 1-2 3',
  'heading-4': 'M3 5v14m9-14v14M3 12h9m6 0-3 5h6m-2-2v5',
  'list-bullets': 'M4 6h.01M4 12h.01M4 18h.01M9 6h11M9 12h11M9 18h11',
  'list-numbers': 'M4 5l2-1v6m-2 0h4m-4 5a2 2 0 1 1 3.4 1.4L4 20h4m4-13h8m-8 10h8',
  'list-check': 'm3 7 2 2 4-4M3 14h6v6H3zm9-7h8m-8 10h8',
  'list-toggle': 'm4 5 4 3-4 3zM12 8h8M12 14h8M12 20h6',
  message: 'M4 5h16v12h-9l-5 4v-4H4zM8 9h8m-8 4h5',
  'horizontal-rule': 'M4 12h16',
  'file-text':
    'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zM14 2v6h6M16 13H8M16 17H8M10 9H8',
  folder: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
  'more-horizontal':
    'M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm7 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2zm-14 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2z',
};

export function Icon(props: IconProps) {
  const d = () => PATHS[props.name] ?? '';
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={props.size ?? 16}
      height={props.size ?? 16}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
      aria-hidden="true"
    >
      <path d={d()} />
    </svg>
  );
}
