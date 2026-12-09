import { For } from 'solid-js';
import { t } from '@/i18n';
import { tagKey } from '@/services';
import { useNotesStore } from '@/store';
import { TAG_COLORS, type TagColor } from '@/types';

const colorLabels = {
  '': 'Default',
  red: 'Red',
  orange: 'Orange',
  green: 'Green',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
} as const;

export function useTagColor() {
  const colors = useNotesStore((state) => state.tagColors);
  return (tag: string) => {
    const key = tagKey(tag);
    const palette = colors();
    return Object.hasOwn(palette, key) ? palette[key] : undefined;
  };
}

export function TagColorField(props: {
  value: TagColor | '';
  onSelect: (color: TagColor | '') => void;
}) {
  return (
    <fieldset class="space-y-2">
      <legend class="text-sm">{t('Tag color')}</legend>
      <div class="flex flex-wrap gap-2">
        <For each={['', ...TAG_COLORS] as const}>
          {(color) => (
            <label
              class="notick-tag-swatch relative grid size-8 cursor-pointer place-items-center rounded-full"
              data-tag-color={color || undefined}
              title={t(colorLabels[color])}
            >
              <input
                type="radio"
                name="tag-color"
                class="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0"
                aria-label={t(colorLabels[color])}
                value={color}
                checked={color === props.value}
                onChange={() => props.onSelect(color)}
              />
              <span
                aria-hidden="true"
                class="size-5 rounded-full border border-base-content/30 peer-checked:ring-2 peer-checked:ring-base-content peer-checked:ring-offset-2 peer-checked:ring-offset-base-100 peer-focus-visible:outline-2"
              />
            </label>
          )}
        </For>
      </div>
    </fieldset>
  );
}
