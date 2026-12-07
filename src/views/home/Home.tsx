import { t } from '@/i18n';
/** Home route: workspace landing. The editor empty state lives in the sidebar flow. */
export function Home() {
  return (
    <div class="flex h-full flex-col items-center justify-center gap-2 text-center">
      <p class="text-sm text-base-content/80">
        {t('Select a note in the sidebar or create a new one.')}
      </p>
      <p class="text-xs text-base-content/70">{t('Notes live in this browser only.')}</p>
    </div>
  );
}

export default Home;
