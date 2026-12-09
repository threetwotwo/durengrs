import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { MGMT, type TreeGrade, currentScores, newestFirst, sampleTotal } from '../lib/grading';
import { failUrl, fruitUrl, qcFailReportUrl, useRoute } from '../lib/router';
import { GradeTag } from './HarvestBits';
import { Link } from './Link';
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

/** A failed-fruit report's page: in the shop's QC page, or the app's. */
export function useFailLink() {
  const inQc = useRoute().tab === 'qc';
  return (id: string) => (inQc ? qcFailReportUrl(id) : failUrl(id));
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

type Photo = { url: string; medium?: string; thumb?: string };

/** Photos full screen: swipe through with the arrows or keys, close with × or Escape. */
const PhotoViewer: React.FC<{ photos: Photo[]; at: number; onClose: () => void }> = ({ photos, at, onClose }) => {
  const { t } = useT();
  const [i, setI] = useState(at);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setI((x) => Math.min(photos.length - 1, x + 1));
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [photos.length, onClose]);
  const p = photos[i];
  return (
    <div role="dialog" aria-modal="true" aria-label={t('qc.photos')} className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center" onClick={onClose}>
      <img src={p.medium || p.url} alt="" className="max-w-full max-h-full object-contain" onClick={(e) => e.stopPropagation()} />
      <button type="button" onClick={onClose} aria-label={t('common.close')} className="absolute top-3 right-3 p-2 rounded-full bg-white/10 text-white hover:bg-white/20">
        <X className="w-6 h-6" />
      </button>
      {photos.length > 1 && (
        <>
          <button type="button" disabled={i === 0} onClick={(e) => (e.stopPropagation(), setI(i - 1))} aria-label={t('qch.prev')} className="absolute left-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/10 text-white disabled:opacity-30">
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button type="button" disabled={i === photos.length - 1} onClick={(e) => (e.stopPropagation(), setI(i + 1))} aria-label={t('qch.next')} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/10 text-white disabled:opacity-30">
            <ChevronRight className="w-6 h-6" />
          </button>
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-white/80 tabular">{i + 1} / {photos.length}</span>
        </>
      )}
    </div>
  );
};

export const Thumbs: React.FC<{ photos?: Photo[]; size?: 'sm' | 'lg' }> = ({ photos, size = 'sm' }) => {
  const [open, setOpen] = useState<number | null>(null);
  if (!photos?.length) return null;
  return (
    <div className={size === 'lg' ? 'grid grid-cols-2 sm:grid-cols-4 gap-2' : 'flex gap-1.5 overflow-x-auto pt-2'}>
      {photos.map((p, i) => (
        <button key={p.url} type="button" onClick={() => setOpen(i)} className="shrink-0 rounded-lg overflow-hidden border border-slate-200 hover:ring-2 hover:ring-emerald-500">
          <img src={size === 'lg' ? p.medium || p.url : p.thumb || p.medium || p.url} alt="" loading="lazy" className={size === 'lg' ? 'w-full aspect-square object-cover' : 'w-20 h-20 object-cover'} />
        </button>
      ))}
      {open !== null && <PhotoViewer photos={photos} at={open} onClose={() => setOpen(null)} />}
    </div>
  );
};

/** When a fruit was graded: its saved time, except a sheet grading (saved when imported), dated by its fruit. */
const gradedOn = (g: TreeGrade) => (g.from === 'sheet' ? g.date : (g.at || '').slice(0, 10) || g.date);

type Entry = { kind: 'grade'; at: string; g: TreeGrade } | { kind: 'fail'; at: string; f: import('../shared/harvestWindow').FruitFeedback };

/**
 * A tree's QC history, newest first: every grading (the fruit, its grade and total, the shop's six scores, ripeness,
 * who, note, photos) and every fruit that failed in the store (reasons, note, photos), photos opening full screen.
 * On the tree page, and under a fruit's grading (`current`: that fruit's grading, marked).
 */
export const QcHistory: React.FC<{ treeId: string; current?: string; limit?: number; title?: boolean }> = ({ treeId, current, limit = 20, title = true }) => {
  const { t, locale } = useT();
  const { treeGrades, fruitFeedback } = useFarm();
  const [all, setAll] = useState(false);
  const failLink = useFailLink();
  const entries = useMemo<Entry[]>(() => {
    const grades: Entry[] = treeGrades.filter((g) => g.treeId === treeId).sort(newestFirst).map((g) => ({ kind: 'grade', at: gradedOn(g), g }));
    const fails: Entry[] = fruitFeedback.filter((f) => f.treeId === treeId).map((f) => ({ kind: 'fail', at: f.openedDate, f }));
    return [...grades, ...fails].sort((a, b) => b.at.localeCompare(a.at));
  }, [treeGrades, fruitFeedback, treeId]);
  if (!entries.length) return null;
  const shown = all ? entries : entries.slice(0, limit);
  const code = (c?: string) => (c ? c.replace(/^(.+)-\d{4}(\d{4})-(\d+)$/, '$1-$2-$3') : '');
  const fruitLink = (c?: string, isCurrent?: boolean) =>
    c && !isCurrent ? (
      <Link to={fruitUrl(c)} className="font-mono text-emerald-800 underline underline-offset-2">{code(c)}</Link>
    ) : c ? (
      <span className="font-mono text-slate-700">{code(c)}</span>
    ) : null;
  return (
    <section aria-labelledby={title ? 'qch-h' : undefined} className={title ? 'bg-white rounded-xl border border-slate-200 p-4' : ''}>
      {title && (
        <h2 id="qch-h" className="text-sm font-bold text-slate-900 mb-1">
          {t('qch.title')} <span className="font-normal text-slate-500">· {entries.length}</span>
        </h2>
      )}
      <ol className="relative border-l-2 border-slate-100 ml-1.5">
        {shown.map((e) => {
          if (e.kind === 'fail') {
            const f = e.f;
            return (
              <li key={`f-${f.id}`} className="relative pl-4 py-3">
                <span className="absolute -left-[7px] top-4 w-3 h-3 rounded-full bg-rose-500 ring-2 ring-white" />
                <div className="flex items-center gap-2 flex-wrap text-sm">
                  <span className="px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[11px] font-bold">{t('qcf.failed')}</span>
                  <span className="text-slate-500 tabular">{t('qch.opened', { d: formatShortDate(f.openedDate) })}{f.pickDate ? ` · ${t('qch.picked', { d: formatShortDate(f.pickDate) })}` : ''}</span>
                  {fruitLink(f.fruitCode)}
                  {f.weightG ? <span className="text-slate-500 tabular">{f.weightG.toLocaleString(locale)} g</span> : null}
                  <Link to={failLink(f.id)} className="ml-auto text-xs font-semibold text-emerald-800 hover:underline">{t('fd.open')}</Link>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {f.reasons.map((r) => (
                    <span key={r} className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 text-[11px] font-semibold">{t(`qcf.r.${r}`)}</span>
                  ))}
                </div>
                {(f.note || f.by) && <p className="mt-1 text-xs text-slate-600">{[f.note, f.by ? t('qch.by', { who: f.by }) : ''].filter(Boolean).join(' · ')}</p>}
                <Thumbs photos={f.photos} />
              </li>
            );
          }
          const g = e.g;
          const st = sampleTotal(g);
          const sc = currentScores(g.qc);
          const isCurrent = g.id === current;
          return (
            <li key={`g-${g.id}`} className={`relative pl-4 py-3 ${isCurrent ? 'bg-emerald-50/60 -mr-2 pr-2 rounded-r-lg' : ''}`}>
              <span className={`absolute -left-[7px] top-4 w-3 h-3 rounded-full ring-2 ring-white ${st.grade === 'high' ? 'bg-amber-400' : st.grade === 'low' ? 'bg-orange-700' : 'bg-slate-400'}`} />
              <div className="flex items-center gap-2 flex-wrap text-sm">
                <GradeTag grade={st.grade} pct={st.complete ? st.pct : undefined} />
                <span className="text-slate-500 tabular">
                  {g.at && g.from !== 'sheet' ? `${t('qch.graded', { d: formatShortDate(gradedOn(g)) })} · ` : ''}
                  {g.date ? t('qch.picked', { d: formatShortDate(g.date) }) : ''}
                </span>
                {fruitLink(g.fruitCode, isCurrent)}
                {g.weightG ? <span className="text-slate-500 tabular">{g.weightG.toLocaleString(locale)} g</span> : null}
                {g.ripeness && (
                  <span className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${g.ripeness === 'pas' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{t(`qcs.ripe.${g.ripeness}`)}</span>
                )}
                {g.from === 'sheet' && <span className="text-[11px] text-slate-400">{t('qc.sheet')}</span>}
                {isCurrent && <span className="text-[11px] font-semibold text-emerald-800">{t('qc.thisFruit')}</span>}
              </div>
              {MGMT.some((c) => sc[c.key] !== undefined) && (
                <p className="mt-1 text-[11px] text-slate-600 tabular">
                  {MGMT.filter((c) => sc[c.key] !== undefined)
                    .map((c) => `${t(`qc.c.${c.key}`)} ${Math.round(sc[c.key]! * 10) / 10}`)
                    .join(' · ')}
                </p>
              )}
              {(g.note || g.by) && <p className="mt-1 text-xs text-slate-600">{[g.note, g.by ? t('qch.by', { who: g.by }) : ''].filter(Boolean).join(' · ')}</p>}
              <Thumbs photos={g.photos} />
            </li>
          );
        })}
      </ol>
      {entries.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="mt-1 text-sm font-semibold text-emerald-800 hover:underline">
          {t('qch.more', { n: entries.length - shown.length })}
        </button>
      )}
    </section>
  );
};
