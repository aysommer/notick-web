import type { JSX } from 'solid-js';
import { t } from '@/i18n';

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
    <header class="flex min-h-11 shrink-0 items-center gap-2 bg-base-100 px-2 sm:px-4">
      <nav class="flex min-w-0 items-center gap-1.5 text-sm" aria-label={t('Breadcrumb')}>
        {props.crumbs?.map((crumb, i) => (
          <>
            {i > 0 && (
              <span
                class="shrink-0 text-base-content/50"
                classList={{ 'max-sm:hidden': i < (props.crumbs?.length ?? 0) - 2 }}
              >
                /
              </span>
            )}
            {crumb.onClick ? (
              <button
                type="button"
                class="min-w-0 truncate text-base-content/75 hover:text-base-content max-sm:min-h-11"
                classList={{ 'max-sm:hidden': i > 0 && i < (props.crumbs?.length ?? 0) - 2 }}
                onClick={crumb.onClick}
              >
                {crumb.label}
              </button>
            ) : (
              <span aria-current="page" class="min-w-0 truncate font-medium">
                {crumb.label}
              </span>
            )}
          </>
        ))}
      </nav>
      <div class="ml-auto flex items-center gap-1">{props.actions}</div>
    </header>
  );
}
