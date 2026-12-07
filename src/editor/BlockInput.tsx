import { createEffect, Show } from 'solid-js';
import { blockRegistry } from '@/blocks';
import type { Block } from '@/types';
import { t } from '@/i18n';
import { BlockReference } from './BlockReference';
import { textareaSize } from './textareaSize';

interface BlockInputProps {
  block: Block;
  number?: number;
  expanded: boolean;
  onFocus: () => void;
  onBlur: () => void;
  onBeforeInput: (element: HTMLTextAreaElement) => void;
  onInput: (element: HTMLTextAreaElement) => void;
  onKeyDown: (event: KeyboardEvent, element: HTMLElement) => void;
  onCheck: (checked: boolean) => void;
  onToggle: () => void;
}

export function BlockInput(props: BlockInputProps) {
  const definition = () => blockRegistry[props.block.type];

  return (
    <div
      class="notick-block-body flex min-w-0 flex-1 items-start gap-2 rounded"
      classList={{ 'bg-base-200 px-2 py-1': props.block.type === 'callout' }}
    >
      <Show when={props.block.type === 'bulletedList'}>
        <span aria-hidden="true" class="notick-block-marker select-none leading-6">
          •
        </span>
      </Show>
      <Show when={props.block.type === 'numberedList'}>
        <span aria-hidden="true" class="notick-block-marker select-none leading-6">
          {props.number}.
        </span>
      </Show>
      <Show when={props.block.type === 'toDoList'}>
        <label class="notick-checkbox-target grid shrink-0 place-items-center">
          <input
            type="checkbox"
            class="checkbox checkbox-sm size-4"
            aria-label={t('Completed')}
            checked={props.block.checked ?? false}
            onChange={(event) => props.onCheck(event.currentTarget.checked)}
          />
        </label>
      </Show>
      <Show when={props.block.type === 'toggleList'}>
        <button
          type="button"
          class="btn btn-ghost btn-xs notick-touch-square"
          aria-label={t('Toggle nested blocks')}
          aria-expanded={props.expanded}
          onClick={props.onToggle}
        >
          <span aria-hidden="true">{props.expanded ? '▾' : '▸'}</span>
        </button>
      </Show>
      <Show when={props.block.type === 'callout'}>
        <span aria-hidden="true" class="notick-block-marker select-none leading-6">
          ⓘ
        </span>
      </Show>
      <Show when={props.block.type === 'link' && props.block.target}>
        <BlockReference
          block={props.block}
          events={{
            onFocus: props.onFocus,
            onBlur: props.onBlur,
            onKeyDown: (event) => {
              if (event.key !== 'Enter') props.onKeyDown(event, event.currentTarget);
            },
          }}
        />
      </Show>
      <Show when={props.block.type !== 'link'}>
        <Show
          when={props.block.type !== 'divider'}
          fallback={
            <button
              type="button"
              data-block-input
              class="w-full cursor-text py-3 focus-visible:outline-2"
              aria-label={t('Divider')}
              onFocus={props.onFocus}
              onBlur={props.onBlur}
              onKeyDown={(event) => props.onKeyDown(event, event.currentTarget)}
            >
              <hr class="border-base-300" />
            </button>
          }
        >
          <textarea
            ref={(element) => {
              const fit = textareaSize(element);
              createEffect(() => {
                const text = props.block.text;
                if (element.value !== text) element.value = text;
                fit();
              });
            }}
            data-block-input
            rows={1}
            aria-label={t(definition().label)}
            placeholder={t("Press '/' to insert blocks")}
            class={`notick-block-input min-w-0 flex-1 rounded bg-transparent outline-none ${definition().class}`}
            classList={{
              'line-through opacity-60': props.block.type === 'toDoList' && props.block.checked,
            }}
            onFocus={props.onFocus}
            onBlur={props.onBlur}
            onBeforeInput={(event) => props.onBeforeInput(event.currentTarget)}
            onInput={(event) => props.onInput(event.currentTarget)}
            onKeyDown={(event) => props.onKeyDown(event, event.currentTarget)}
          />
        </Show>
      </Show>
    </div>
  );
}
