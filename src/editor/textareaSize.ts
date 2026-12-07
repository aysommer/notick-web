import { onCleanup } from 'solid-js';

export function textareaSize(element: HTMLTextAreaElement): () => void {
  if (CSS.supports('field-sizing', 'content')) return () => {};

  const fit = () => {
    element.style.height = 'auto';
    element.style.height = element.scrollHeight + 'px';
  };

  let width = 0;
  const observer = new ResizeObserver(([entry]) => {
    if (entry.contentRect.width === width) return;
    width = entry.contentRect.width;
    fit();
  });

  element.addEventListener('input', fit);
  observer.observe(element);
  onCleanup(() => {
    observer.disconnect();
    element.removeEventListener('input', fit);
  });

  return fit;
}
