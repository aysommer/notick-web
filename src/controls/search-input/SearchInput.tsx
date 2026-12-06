import type { JSX } from 'solid-js';

export interface SearchInputProps extends JSX.InputHTMLAttributes<HTMLInputElement> {
  /** Shortcut hint shown on the right edge, e.g. "Ctrl+K" */
  hint?: string;
}

/** Search/filter input for the sidebar. */
export function SearchInput(props: SearchInputProps) {
  return (
    <label class="relative block">
      <input
        type="search"
        placeholder={props.placeholder ?? 'Search or ask'}
        class="input input-sm input-bordered w-full bg-base-200/60 pr-16 text-sm"
        {...props}
      />
      {props.hint && (
        <kbd class="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-base-300 bg-base-100 px-1.5 py-0.5 text-[10px] text-base-content/50">
          {props.hint}
        </kbd>
      )}
    </label>
  );
}
