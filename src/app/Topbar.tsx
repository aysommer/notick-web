import type { JSX } from 'solid-js';

export interface TopbarProps {
  /** Breadcrumb trail, left to right. The last entry renders as the current page. */
  crumbs?: { label: string; onClick?: () => void }[];
  /** Optional trailing actions (buttons, badges). */
  actions?: JSX.Element;
}

/**
 * Shared top bar for every route: breadcrumb trail plus an actions slot.
 * Kept dumb on purpose — routes own the data, this owns the layout.
 */
export function Topbar(props: TopbarProps) {
  return (
    <header class="flex h-11 shrink-0 items-center gap-2 border-b border-base-300/40 bg-base-100 px-4">
      <nav class="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
        {props.crumbs?.map((crumb, i) => (
          <>
            {i > 0 && <span class="text-base-content/30">/</span>}
            {crumb.onClick ? (
              <button
                type="button"
                class="truncate text-base-content/50 hover:text-base-content"
                onClick={crumb.onClick}
              >
                {crumb.label}
              </button>
            ) : (
              <span class="truncate font-medium">{crumb.label}</span>
            )}
          </>
        ))}
      </nav>
      <div class="ml-auto flex items-center gap-1">{props.actions}</div>
    </header>
  );
}
