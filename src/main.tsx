import './lib/zod-setup.ts';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import { useStore } from './store/store.ts';
import './lib/device.ts';
import { watchUpdates } from './lib/update.ts';
import { startAccounts } from './sync/account.ts';
import { startFriends } from './sync/friends.ts';
import { startTogether } from './sync/together.ts';
import { App } from './ui/App.tsx';

startFriends();
startTogether();
void useStore.getState().init().then(startAccounts);
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) void watchUpdates().catch(() => { /* Works without it, only less instantly. */ });
