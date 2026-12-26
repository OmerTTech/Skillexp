import { towards } from '../domain/progress.ts';
import { useT } from '../i18n/index.ts';

/** What the target date means for this week. Says nothing when there is no date or nothing is left to learn. */
export function Due({ due, left }: { due: string | undefined; left: [number, number] }) {
  const { t } = useT();
  const to = towards(due, left);
  if (!to || left[1] <= 0) return null;
  if (to.days < 0) return <p className="text-muted">{t('duePast')}</p>;
  return <p><strong>{to.days ? t('dueDays', { n: to.days }) : t('dueToday')}</strong> {to.days > 0 && t('dueWeek', { a: to.hours[0], b: to.hours[1] })}{to.days > 0 && to.hours[0] > 40 && <span className="mt-1 block text-muted">{t('dueTight')}</span>}</p>;
}
