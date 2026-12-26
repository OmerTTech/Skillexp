import { useStore } from '../store/store.ts';
/** The app setting wins; "system" follows the operating system. */
export const motionOff = (): boolean => {
  const m = useStore.getState().settings.motion;
  return m === 'off' || (m === 'system' && matchMedia('(prefers-reduced-motion: reduce)').matches);
};
