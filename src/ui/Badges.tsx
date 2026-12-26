import { useState } from 'react';
import type { Badge, BadgeId } from '../domain/game.ts';
import { numberText, useT } from '../i18n/index.ts';
import { Icon, Meter, type IconName } from './bits.tsx';

const ICON: Record<BadgeId, IconName> = { skills: 'check', streak: 'flame', branches: 'branch', maps: 'star', practice: 'dumbbell', gold: 'crown', reviews: 'again', proof: 'file', chests: 'chest' };
/** `tier` also shows as pips, so that a medal says how far it is without its colour. */
export const Medal = ({ id, tier, tiers = 0 }: { id: BadgeId; tier: number; tiers?: number }) => (
  <span className={`relative grid size-12 shrink-0 place-items-center rounded-2xl ${tier ? 'bg-gold text-[#2f2203] shadow-[0_4px_var(--gold-deep)]' : 'bg-(--lock) text-(--lock-ink) shadow-[0_4px_var(--lock-deep)]'}`}><Icon name={ICON[id]} size={24} />
    {tier > 0 && <span className="absolute -bottom-1.5 -right-1.5 grid size-6 place-items-center rounded-full border-2 border-bg bg-ink text-xs font-black text-bg" title={tiers ? `${tier} / ${tiers}` : String(tier)}>{tier}</span>}</span>
);

export function Badges({ list }: { list: Badge[] }) {
  const { t, lang } = useT();
  const [all, setAll] = useState(false);
  // The one that is almost reached is the one worth looking at.
  const near = (b: Badge) => (b.goal ? (b.have - b.from) / (b.goal - b.from) : 2);
  const order = [...list].sort((a, b) => Number(b.tier > 0) - Number(a.tier > 0) || near(b) - near(a)), shown = all ? order : order.slice(0, 3);
  return (
    <section><div className="mb-4 mt-12 flex items-center justify-between gap-3"><h2 className="text-2xl">{t('badges')}</h2><button type="button" className="key quiet text-sm" aria-expanded={all} onClick={() => setAll(!all)}>{t(all ? 'showLess' : 'showAll')}</button></div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{shown.map((b) => <li key={b.id} className="sheet flex items-center gap-4 p-3.5"><Medal id={b.id} tier={b.tier} tiers={b.tiers} />
        <div className="min-w-0 flex-1"><p className="flex justify-between gap-2 font-extrabold leading-tight"><span>{t(`b_${b.id}`)}</span>{b.goal && <span className="shrink-0 text-sm tabular-nums text-muted">{numberText(lang, b.have)} / {numberText(lang, b.goal)}</span>}</p>
          <p className="mb-1.5 truncate text-sm text-muted">{b.goal ? t(`bn_${b.id}`, { n: b.goal }) : t('badgeTop')}</p>
          {b.goal && <Meter value={Math.round(Math.max(0, near(b)) * 100)} label={t(`b_${b.id}`)} fill="var(--gold)" />}</div></li>)}</ul></section>
  );
}
