import { Show } from 'solid-js';
import { t } from '@/i18n';
import {
  PageList,
  TagDirectory,
  useFavoritePages,
  useRecentPages,
  useWorkspaceTags,
} from '@/workspace';

const cardClass =
  'flex min-h-14 min-w-0 items-center gap-3 rounded-xl bg-(--notick-panel) px-4 py-3 text-sm hover:bg-(--notick-selection)';
const listClass = 'grid gap-2 sm:grid-cols-2';

export function Home() {
  const favorites = useFavoritePages();
  const recent = useRecentPages();
  const tags = useWorkspaceTags();

  return (
    <Show
      when={favorites().length || recent().length || tags().length}
      fallback={
        <div class="flex h-full flex-col items-center justify-center px-6 text-center sm:px-12">
          <p class="text-sm text-base-content/80">
            {t('Open a page in the sidebar or create one.')}
          </p>
        </div>
      }
    >
      <div class="min-h-0 flex-1 overflow-y-auto">
        <div class="mx-auto w-full max-w-4xl space-y-8 px-5 py-7 sm:px-10 sm:py-12">
          <h1 class="text-3xl font-semibold">{t('Home')}</h1>
          <Show when={favorites().length}>
            <section aria-label={t('Favorites')} class="space-y-3">
              <h2 class="text-xl font-semibold">{t('Favorites')}</h2>
              <PageList pages={favorites()} class={listClass} linkClass={cardClass} />
            </section>
          </Show>
          <Show when={recent().length}>
            <section aria-label={t('Recent pages')} class="space-y-3">
              <h2 class="text-xl font-semibold">{t('Recent pages')}</h2>
              <PageList pages={recent()} class={listClass} linkClass={cardClass} />
            </section>
          </Show>
          <TagDirectory tags={tags()} />
        </div>
      </div>
    </Show>
  );
}

export default Home;
