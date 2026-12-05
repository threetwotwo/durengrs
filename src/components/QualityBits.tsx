import React, { useMemo } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { sampleTotal } from '../lib/grading';
import { formatShortDate } from '../lib/treatments';
import { MIN_OUTCOMES, type TreeKpi, type WindowStats, fruitOutcomes, treeKpi, windowStats } from '../shared/harvestWindow';
import type { DurianTree } from '../types';
import { useVarietyName } from './useFruits';

/** Every tree's store quality this season (shared/harvestWindow treeKpi): picked, graded, failed, fail rate. */
export function useTreeKpis(): Map<string, TreeKpi> {
  const { harvests, treeGrades, fruitFeedback } = useFarm();
  return useMemo(() => {
    const graded = new Set(treeGrades.map((g) => g.id));
    const withTree = harvests.filter((h): h is typeof h & { treeId: string } => !!h.treeId);
    const ids = new Set([...withTree.map((h) => h.treeId), ...fruitFeedback.map((f) => f.treeId)]);
    return new Map([...ids].map((id) => [id, treeKpi(id, withTree, (s) => graded.has(s), fruitFeedback)]));
  }, [harvests, treeGrades, fruitFeedback]);
}

/** Each variety's outcomes by season week and its good harvest window (shared/harvestWindow). */
export function useHarvestWindows(): WindowStats[] {
  const { harvests, treeGrades, fruitFeedback, allTrees } = useFarm();
  return useMemo(() => {
    const variety = new Map(allTrees.map((x) => [x.id, x.variant]));
    const grades = new Map(treeGrades.map((g) => [g.id, sampleTotal(g).grade]));
    const withTree = harvests.filter((h): h is typeof h & { treeId: string } => !!h.treeId);
    return windowStats(fruitOutcomes(withTree, (id) => variety.get(id), (s) => grades.get(s), fruitFeedback));
  }, [harvests, treeGrades, fruitFeedback, allTrees]);
}

const pct = (r?: number) => (r === undefined ? '—' : `${Math.round(r * 100)}%`);

/** On a tree's page: "Kualitas di toko" this season, and its last failure (reasons, photo). */
export const TreeQualityCard: React.FC<{ tree: DurianTree }> = ({ tree }) => {
  const { t } = useT();
  const k = useTreeKpis().get(tree.id);
  if (!k || (!k.picked && !k.failed)) return null;
  const stat = (label: string, value: React.ReactNode, tone = 'text-slate-900') => (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`text-xl font-bold tabular ${tone}`}>{value}</dd>
    </div>
  );
  return (
    <section aria-labelledby="tq-h" className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-baseline gap-2 flex-wrap">
        <h2 id="tq-h" className="text-sm font-bold text-slate-900">{t('tq.title')}</h2>
        {k.since && <span className="text-xs text-slate-500">{t('tq.since', { d: formatShortDate(k.since) })}</span>}
        {k.recheck && (
          <span className="ml-auto inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">
            <AlertTriangle className="w-3.5 h-3.5" />
            {t('tq.recheck')}
          </span>
        )}
      </div>
      <dl className="grid grid-cols-4 gap-2">
        {stat(t('tq.picked'), k.picked)}
        {stat(t('tq.graded'), k.graded)}
        {stat(t('tq.failed'), k.failed, k.failed ? 'text-rose-700' : 'text-slate-900')}
        {stat(t('tq.rate'), pct(k.rate), (k.rate || 0) >= 0.2 ? 'text-rose-700' : 'text-slate-900')}
      </dl>
      {k.last && (
        <div className="flex gap-3 pt-3 border-t border-slate-100">
          {k.last.photos?.[0] && (
            <a href={k.last.photos[0].url} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={k.last.photos[0].thumb || k.last.photos[0].url} alt="" className="w-16 h-16 rounded-lg object-cover border border-slate-200" />
            </a>
          )}
          <div className="min-w-0 text-sm">
            <p className="text-slate-500">{t('tq.last', { d: formatShortDate(k.last.openedDate) })}{k.last.fruitCode ? ` · ${k.last.fruitCode}` : ''}</p>
            <p className="mt-1 flex flex-wrap gap-1">
              {k.last.reasons.map((r) => (
                <span key={r} className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 text-[11px] font-semibold">{t(`qcf.r.${r}`)}</span>
              ))}
            </p>
            {k.last.note && <p className="mt-1 text-xs text-slate-600">{k.last.note}</p>}
          </div>
        </div>
      )}
    </section>
  );
};

/**
 * "Masa panen bagus" (Grading tab): per variety, its fruits with an outcome by week of the trees' season (bad =
 * failed in the store or graded Low), by days between picking and opening, and the good window once there are
 * enough outcomes (at least MIN_OUTCOMES); PANEN reads it back for fruit picked outside it.
 */
export const HarvestWindowSection: React.FC = () => {
  const { t } = useT();
  const name = useVarietyName();
  const stats = useHarvestWindows();
  if (!stats.length) return null;
  return (
    <section aria-labelledby="hw-h" className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
      <div>
        <h2 id="hw-h" className="text-sm font-bold text-slate-900">{t('hw.title')}</h2>
        <p className="text-xs text-slate-500">{t('hw.desc', { n: MIN_OUTCOMES })}</p>
      </div>
      {stats.map((s) => {
        const w = s.window;
        return (
          <div key={s.variety} className="space-y-1.5">
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="font-semibold text-slate-900">{name(s.variety) || s.variety}</span>
              <span className="text-xs text-slate-500">{t('hw.count', { n: s.n, bad: s.bad })}</span>
              <span className={`ml-auto text-xs font-semibold ${w ? 'text-emerald-800' : 'text-slate-500'}`}>
                {w ? t('hw.window', { from: w.from, to: w.to }) : t('hw.notYet', { n: Math.max(0, MIN_OUTCOMES - s.n) })}
              </span>
            </div>
            {/* One bar per season week: green good, red bad; the good window outlined. */}
            <div className="flex items-end gap-1 overflow-x-auto pb-1" role="img" aria-label={t('hw.bars', { v: name(s.variety) || s.variety })}>
              {s.weeks.map((wk) => {
                const inside = w && (wk.week - 1) * 7 + 1 >= w.from && wk.week * 7 <= w.to;
                const h = (n: number) => `${Math.max(n ? 6 : 0, Math.min(48, n * 6))}px`;
                return (
                  <div key={wk.week} className={`flex flex-col items-center shrink-0 w-9 rounded-md pt-1 ${inside ? 'bg-emerald-50 ring-1 ring-emerald-300' : ''}`} title={t('hw.week.title', { w: wk.week, n: wk.n, bad: wk.bad })}>
                    <div className="flex flex-col-reverse w-5 min-h-[4px]">
                      <span className="bg-emerald-500 rounded-b-sm" style={{ height: h(wk.n - wk.bad) }} />
                      <span className="bg-rose-500 rounded-t-sm" style={{ height: h(wk.bad) }} />
                    </div>
                    <span className="mt-1 text-[10px] text-slate-500 tabular">{t('hw.wk', { w: wk.week })}</span>
                  </div>
                );
              })}
            </div>
            {s.shelf.some((x) => x.n) && (
              <p className="text-[11px] text-slate-500">
                {t('hw.shelf')}{' '}
                {s.shelf
                  .filter((x) => x.n)
                  .map((x) => t('hw.shelf.bin', { d: x.label, bad: x.bad, n: x.n }))
                  .join(' · ')}
              </p>
            )}
          </div>
        );
      })}
    </section>
  );
};
