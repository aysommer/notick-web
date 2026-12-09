import { useLocation, useNavigate } from '@tanstack/solid-router';

export function useOpenSettings() {
  const location = useLocation();
  const navigate = useNavigate();

  return (settings: 'app' | 'account' = 'app') => {
    const current = location();
    void navigate({
      to: current.pathname,
      hash: current.hash,
      search: { settings },
      replace: true,
      resetScroll: false,
      hashScrollIntoView: false,
    });
  };
}
