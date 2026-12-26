import { useSyncExternalStore } from 'react';
export type Page = 'today' | 'map' | 'path' | 'maps' | 'new' | 'growth' | 'settings' | 'friends' | 'profile' | 'share';
export interface Route { page: Page; mapId?: string; nodeId?: string }
const PAGES: Page[] = ['today', 'map', 'path', 'maps', 'new', 'growth', 'settings', 'friends', 'profile', 'share'];
const read = () => location.hash;
const listen = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export function parseRoute(hash: string): Route {
  const [page, mapId, nodeId] = hash.replace(/^#\/?/, '').split('/');
  return { page: PAGES.includes(page as Page) ? (page as Page) : 'today', ...(mapId ? { mapId } : {}), ...(nodeId ? { nodeId } : {}) };
}
export const href = (page: Page, mapId?: string, nodeId?: string) => `#/${[page, mapId, nodeId].filter(Boolean).join('/')}`;
export const go = (page: Page, mapId?: string, nodeId?: string) => { location.hash = href(page, mapId, nodeId); };
export const useRoute = () => parseRoute(useSyncExternalStore(listen, read));
