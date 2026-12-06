import type { JSX } from 'solid-js';

export interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  /** daisyUI size class shortcut */
  size?: 'xs' | 'sm' | 'lg';
  /** daisyUI visual variant */
  variant?: 'ghost' | 'primary' | 'outline';
}

/**
 * Generic button primitive. daisyUI classes are composed, not inherited,
 * so all variants are explicit here.
 */
export function Button(props: ButtonProps) {
  const sizeClass = () =>
    props.size === 'xs'
      ? 'btn-xs'
      : props.size === 'sm'
        ? 'btn-sm'
        : props.size === 'lg'
          ? 'btn-lg'
          : '';
  const variantClass = () =>
    props.variant === 'ghost'
      ? 'btn-ghost'
      : props.variant === 'primary'
        ? 'btn-primary'
        : props.variant === 'outline'
          ? 'btn-outline'
          : '';

  return (
    <button
      type="button"
      class={`btn ${sizeClass()} ${variantClass()} ${props.class ?? ''}`}
      {...props}
    >
      {props.children}
    </button>
  );
}
