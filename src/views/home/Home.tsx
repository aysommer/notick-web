import { t } from '@/i18n';
/** Home route: workspace landing. The editor empty state lives in the sidebar flow. */
export function Home() {
  return (
    <div class="flex h-full flex-col items-center justify-center gap-3 px-6 text-center sm:px-12">
      <p class="text-sm text-base-content/80">{t('Open a page in the sidebar or create one.')}</p>
      <p class="text-xs text-base-content/70">{t('Pages are stored in this browser.')}</p>
    </div>
  );
}

export default Home;
