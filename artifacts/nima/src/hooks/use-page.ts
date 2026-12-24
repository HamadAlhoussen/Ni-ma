import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';

export const REFRESH_MS = 15_000;

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = `${title} | نِعمة`;
  }, [title]);
}

const COMPACT = '(max-width: 850px)';

/** Matches the width at which the sidebar becomes a drawer and tables become cards. */
export function useIsCompact(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(COMPACT);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    () => window.matchMedia(COMPACT).matches,
  );
}

export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** Scrolls to the URL hash on navigation and once the target section has loaded. */
export function useHashScroll(ready: boolean) {
  const { hash, key } = useLocation();
  useEffect(() => {
    if (!ready) return;
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
    else window.scrollTo(0, 0);
  }, [hash, key, ready]);
}
