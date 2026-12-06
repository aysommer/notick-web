import type { JSX } from 'solid-js';

export interface TooltipProps {
  /** Plain-text tooltip content (daisyUI tooltip is string-based) */
  content: string;
  placement?: 'top' | 'bottom' | 'left' | 'right';
  children: JSX.Element;
}

/**
 * daisyUI tooltip wrapper. The editor uses it for hover hints like
 * "Click to add below" (see screenshots).
 */
export function Tooltip(props: TooltipProps) {
  const placementClass = () => `tooltip-${props.placement ?? 'top'}`;
  return (
    <span class={`tooltip ${placementClass()}`} data-tip={props.content}>
      {props.children}
    </span>
  );
}
