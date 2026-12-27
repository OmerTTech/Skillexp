import { useEffect, useRef, type ReactNode } from 'react';
import { useT } from '../i18n/index.ts';

const ICONS = {
  eye: 'M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12M12 9.300a2.700 2.700 0 1 0 0 5.400a2.700 2.700 0 0 0 0-5.400', eyeOff: 'M3 10c2.500 4 5.500 5.800 9 5.800s6.500-1.800 9-5.800M12 16v3M6.300 14.300L4.500 17M17.700 14.300l1.800 2.700',
  mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3M5.500 11a6.500 6.500 0 0 0 13 0M12 17.500V21M8.500 21h7', clock: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7.500v4.700l3 2', today: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', map: 'M12 9.500a2.700 2.700 0 1 0 0 5.400a2.700 2.700 0 0 0 0-5.400M10 10.300L6.700 7M14 10.300L17.300 7M12 15v3M5.500 4a1.600 1.600 0 1 0 0 3.200a1.600 1.600 0 0 0 0-3.200M18.500 4a1.600 1.600 0 1 0 0 3.200a1.600 1.600 0 0 0 0-3.200M12 18a1.600 1.600 0 1 0 0 3.200a1.600 1.600 0 0 0 0-3.200', path: 'M9 4L3.5 20M15 4l5.5 16M12 4.5v1.5M12 10.5v2.5M12 17.5V20', down: 'M6 9l6 6 6-6', more: 'M5 12h.01M12 12h.01M19 12h.01', friends: 'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7M2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.300c2.200.8 3.500 2.800 3.500 5.700', profile: 'M12 12a4 4 0 1 0 0-8a4 4 0 0 0 0 8M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5c0 2 1 3 2 3c0-3-.5-6 1.500-9', share: 'M12 15V4M8 7.500L12 3.500l4 4M6 12H4.500v8.500h15V12H18', send: 'M21 3L10 14M21 3l-7 18-4-7-7-4z', globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18', star: 'M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900L6.700 20l1.100-6L3.400 9.800l6-.8z',
  maps: 'M4 5h7v6H4zM13 5h7v10h-7zM4 13h7v6H4z', growth: 'M4 20V12M10 20V6M16 20v-9M21 20H3', settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 7m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M9 17m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
  leave: 'M10 4H5v16h5M14 8l4 4-4 4M9 12h9', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', fit: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2v4M12 18v4M2 12h4M18 12h4', full: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', small: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5', close: 'M6 6l12 12M18 6L6 18', search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M16 16l4 4', up: 'M12 19V6M6 11l6-6 6 6', check: 'M5 13l4 4L19 7',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', play: 'M8 5l11 7-11 7z', dumbbell: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10', chest: 'M4 10a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v9H4zM4 12h16M12 11v4', again: 'M19 8a8 8 0 1 0 1 6M20 4v5h-5', link: 'M14 5h5v5M19 5l-8 8M10 6H5v13h13v-5', file: 'M7 3h7l4 4v14H7zM14 3v5h4', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', branch: 'M6 4v9a4 4 0 0 0 4 4h8M6 8h12M18 8h.01M18 17h.01', crown: 'M4 18L3 7l5 4 4-6 4 6 5-4-1 11z',
};
export type IconName = keyof typeof ICONS;
export const Icon = ({ name, size = 22 }: { name: IconName; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0"><path d={ICONS[name]} /></svg>
);

export const Meter = ({ value, label, fill }: { value: number; label: string; fill?: string }) => (
  <div className="meter" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label} style={fill ? { '--fill': fill } as React.CSSProperties : undefined}><i style={{ width: `${value}%` }} /></div>
);

export function Choice<V extends string>({ label, value, options, onChange, icon }: { label: string; value: V; icon?(v: V): ReactNode; options: [V, string][]; onChange(v: V): void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => <button key={v} type="button" className="key small" aria-pressed={v === value} onClick={() => onChange(v)}>{icon?.(v)}{text}</button>)}
    </div>
  );
}
export const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <label className="block"><span className="mb-1.5 block font-extrabold">{label}</span>{children}{hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}</label>
);

export function Dialog({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useT();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}
      className="sheet rise m-auto mb-0 max-h-[88dvh] w-full max-w-2xl overflow-auto p-0 text-ink backdrop:bg-black/55 sm:mb-auto">
      <div className="p-5 sm:p-7">
        <div className="mb-4 flex items-start justify-between gap-4"><h2 className="text-2xl leading-tight">{title}</h2><button type="button" className="key quiet -mr-2 -mt-1" onClick={onClose} aria-label={t('close')}><Icon name="close" /></button></div>
        {children}
      </div>
    </dialog>
  );
}
