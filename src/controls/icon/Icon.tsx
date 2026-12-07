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
  link: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  close: 'M6 6l12 12M18 6 6 18',
  search: 'M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z',
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  plus: 'M12 5v14M5 12h14',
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
