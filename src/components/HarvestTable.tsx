import React, { useMemo } from 'react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { harvestScores } from '../lib/fieldData';
import type { LogEntry } from '../lib/fieldLog';
import { navigate, qcUrl, treeUrl } from '../lib/router';
import { fruitKey } from '../lib/fruits';
import { sampleTotal } from '../lib/grading';
import { diffDays, todayStr } from '../lib/treatments';
import { Link } from './Link';
import { recordUrl } from './LogParts';
import { GradeDot, ScoreChip } from './HarvestBits';
import { compareTreeIds } from '../shared/treeOrder';

type HarvestEntry = Extract<LogEntry, { kind: 'harvest' }>;

/** A report's grams: its fruits' weights when it has them, else its kilos. */
const grams = (h: HarvestEntry['rec']) => {
  const items = (h.items || []).filter((f) => f && Number.isFinite(f.weightG));
  return items.length ? items.reduce((s, f) => s + f.weightG, 0) : Math.round((h.weightKg || 0) * 1000);
};

/**
 * Laporan PANEN as a table, the look of the fruits table: newest first, a line above each day with its grams and
 * fruit, in all and per variety, then one row per report: tree, variety, fruit, grams, the average weight and
 * scores, who sent it. A row
 * opens the report. On a phone the variety and sender columns are left out and the tree stays in view.
 */
export const HarvestTable: React.FC<{
  entries: LogEntry[];
  /** All the records the day totals count (the shown ones may be the first page only). Default: entries. */
  dayEntries?: LogEntry[];
  /** The variety the records are filtered to; a day's variety chip toggles it. */
  variety?: string | null;
  onVariety?: (v: string | null) => void;
}> = ({ entries, dayEntries, variety, onVariety }) => {
  const { t, locale } = useT();
  const { workerLabel, treeGrades, fruitFeedback } = useFarm();
  // Each fruit's grading (treeGrades/{harvest id}-{place}) and the fruits failed in the store.
  const gradeOf = useMemo(() => new Map(treeGrades.map((g) => [g.id, sampleTotal(g)])), [treeGrades]);
  const failed = useMemo(() => new Set(fruitFeedback.map((x) => x.fruitKey).filter(Boolean)), [fruitFeedback]);
  const here = typeof location !== 'undefined' ? location.hash.replace(/^#/, '') || '/harvest' : '/harvest';
  const rows = useMemo(
    () => // Newest day first; within a day, trees in order (A2, A10, B1).
      (entries.filter((e) => e.kind === 'harvest') as HarvestEntry[]).sort((a, b) => b.rec.date.localeCompare(a.rec.date) || compareTreeIds(a.rec.treeId, b.rec.treeId) || b.at - a.at),
    [entries]
  );
  // Each day's fruit, grams and store rejects, in all and per variety (OC 11 · 19.010 g · 5 gagal 45%), over every
  // record that matches the page's filters, so the numbers follow the block and variety filters.
  const days = useMemo(() => {
    type Sum = { n: number; g: number; failed: number };
    const m = new Map<string, Sum & { byVariety: Map<string, Sum> }>();
    for (const e of (dayEntries || entries) as LogEntry[]) {
      if (e.kind !== 'harvest') continue;
      const h = (e as HarvestEntry).rec;
      const d = m.get(h.date) || { n: 0, g: 0, failed: 0, byVariety: new Map() };
      const g = grams(h);
      const n = h.items?.length || h.fruits || 0;
      const bad = h.items?.length ? h.items.filter((_, i) => failed.has(`${h.id}/${i}`)).length : 0;
      const key = h.variant || '—';
      const v = d.byVariety.get(key) || { n: 0, g: 0, failed: 0 };
      d.n += n;
      d.g += g;
      d.failed += bad;
      v.n += n;
      v.g += g;
      v.failed += bad;
      d.byVariety.set(key, v);
      m.set(h.date, d);
    }
    return m;
  }, [dayEntries, entries, failed]);
  const rate = (x: { n: number; failed: number }) => (x.n ? Math.round((x.failed / x.n) * 100) : 0);
  const today = todayStr();
  const dayLabel = (d: string) => {
    const n = diffDays(today, d);
    if (n === 0) return t('fr.today');
    if (n === 1) return t('fr.yesterday');
    const [y, m, dd] = d.split('-').map(Number);
    return new Date(y, m - 1, dd).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  };
  const num = (n: number, d = 0) => n.toLocaleString(locale, { maximumFractionDigits: d });
  if (!rows.length) return null;

  const th = 'px-2.5 h-10 text-[11px] font-semibold uppercase tracking-wide whitespace-nowrap bg-slate-900 text-slate-200';
  const td = 'px-2.5 py-2 border-b border-slate-100 whitespace-nowrap';
  const wide = 'hidden sm:table-cell';
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-x-auto">
      <table className="w-full text-sm border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={`${th} text-left sticky left-0 z-10`}>{t('fr.col.tree')}</th>
            <th scope="col" className={`${th} text-left`}>{t('gr.grade')}</th>
            <th scope="col" className={`${th} text-left ${wide}`}>{t('fr.col.variant')}</th>
            <th scope="col" className={`${th} text-right`}>{t('hv2.fruit')}</th>
            <th scope="col" className={`${th} text-right`}>{t('fr.col.weight')}</th>
            <th scope="col" className={`${th} text-right`}>{t('fr.col.avgWeight')}</th>
            <th scope="col" className={`${th} text-center`}>{t('fr.col.aroma')}</th>
            <th scope="col" className={`${th} text-center`}>{t('fr.col.skin')}</th>
            <th scope="col" className={`${th} text-center`}>{t('fr.col.shape')}</th>
            <th scope="col" className={`${th} text-left ${wide}`}>{t('fr.by')}</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((e, i) => {
            const h = e.rec;
            const items = (h.items || []).filter((f) => f && Number.isFinite(f.weightG));
            const sc = harvestScores(items);
            const avgG = items.length ? items.reduce((s, f) => s + f.weightG, 0) / items.length : h.weightKg && h.fruits ? (h.weightKg * 1000) / h.fruits : undefined;
            const href = recordUrl(e);
            const d = days.get(h.date);
            return (
              <React.Fragment key={e.key}>
                {h.date !== rows[i - 1]?.rec.date && (
                  <tr>
                    <td colSpan={10} className="p-0 bg-slate-100 border-b border-slate-200">
                      {/* The day's total in grams, large, then each variety's. */}
                      <span className="sticky left-0 flex w-fit max-w-[calc(100vw-3rem)] flex-wrap items-center gap-x-3 gap-y-1.5 px-2.5 py-2">
                        <strong className="text-sm text-slate-900">{dayLabel(h.date)}</strong>
                        {d && (
                          <>
                            <span className="text-base font-bold text-slate-900 tabular">
                              {num(d.g)} g <span className="text-xs font-semibold text-slate-600">· {t('fr.dayN', { n: num(d.n) })}</span>
                            </span>
                            <span
                              className={`text-xs font-bold tabular ${d.failed ? 'text-rose-700' : 'text-slate-500'}`}
                              title={t('fr.dayFailed.hint')}
                            >
                              {t('fr.dayFailed', { n: num(d.failed), p: rate(d) })}
                            </span>
                            {[...d.byVariety.entries()]
                              .sort((a, b) => b[1].g - a[1].g)
                              .map(([v, x]) => {
                                const on = variety === v;
                                const body = (
                                  <>
                                    <strong className={on ? 'text-white' : 'text-emerald-900'}>{v}</strong>
                                    <span className={on ? 'text-slate-200' : 'text-slate-700'}>
                                      {num(x.n)} · {num(x.g)} g
                                    </span>
                                    {x.failed > 0 && (
                                      <span className={`font-semibold ${on ? 'text-rose-200' : 'text-rose-700'}`}>
                                        · {t('fr.dayFailed', { n: num(x.failed), p: rate(x) })}
                                      </span>
                                    )}
                                  </>
                                );
                                const cls = `inline-flex items-baseline gap-1.5 rounded-md border px-2 py-0.5 text-xs tabular ${on ? 'bg-slate-900 border-slate-900' : 'bg-white border-slate-200'}`;
                                return onVariety && v !== '—' ? (
                                  <button
                                    key={v}
                                    type="button"
                                    aria-pressed={on}
                                    title={on ? t('fr.varietyAll') : t('fr.varietyOnly', { v })}
                                    onClick={() => onVariety(on ? null : v)}
                                    className={`${cls} hover:border-slate-400 min-h-7`}
                                  >
                                    {body}
                                  </button>
                                ) : (
                                  <span key={v} className={cls}>
                                    {body}
                                  </span>
                                );
                              })}
                          </>
                        )}
                      </span>
                    </td>
                  </tr>
                )}
                <tr onClick={() => navigate(href)} className="group cursor-pointer hover:bg-slate-50">
                  <td className={`${td} sticky left-0 z-[1] bg-white group-hover:bg-slate-50`}>
                    {h.treeId ? (
                      <Link to={treeUrl(h.treeId)} onClick={(ev) => ev.stopPropagation()} className="font-mono font-bold text-slate-900 hover:underline">
                        {h.treeId}
                      </Link>
                    ) : (
                      <span className="font-semibold text-slate-700">{t('common.blockN', { n: h.block })}</span>
                    )}
                  </td>
                  {/* Each fruit as a small marker: its grade, ✕ failed in the store, + not graded; tap to grade it (again) on the shop QC page. */}
                  <td className={td}>
                    <span className="flex items-center gap-1">
                      {(h.items || []).map((f, idx) => {
                        if (!f || !Number.isFinite(f.weightG) || !h.id) return null;
                        const g = gradeOf.get(`${h.id}-${idx}`);
                        const isFailed = failed.has(`${h.id}/${idx}`);
                        const label = `${f.code || `#${idx + 1}`}: ${isFailed ? t('qcf.failed') : g && g.grade !== 'ungraded' ? `${t(`qc.grade.${g.grade}`)}${g.complete ? ` ${num(g.pct, 1)}%` : ''} · ${t('gr.regradeBtn')}` : t('gr.gradeBtn')}`;
                        return (
                          <Link key={idx} to={qcUrl(fruitKey(h as any, f, idx), here)} onClick={(ev) => ev.stopPropagation()} title={label} aria-label={label} className="rounded-full hover:ring-2 hover:ring-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-600">
                            <GradeDot grade={g?.grade} failed={isFailed} />
                          </Link>
                        );
                      })}
                    </span>
                  </td>
                  <td className={`${td} ${wide} text-slate-700`}>{h.variant || '—'}</td>
                  <td className={`${td} text-right font-semibold text-slate-900`}>
                    <Link to={href} onClick={(ev) => ev.stopPropagation()} className="hover:underline">
                      {num(h.fruits || 0)}
                    </Link>
                  </td>
                  <td className={`${td} text-right text-slate-800`}>{grams(h) ? num(grams(h)) : ''}</td>
                  <td className={`${td} text-right text-slate-800`}>{avgG ? num(avgG) : ''}</td>
                  <td className={`${td} text-center`}>{sc ? <ScoreChip v={sc.aroma} /> : ''}</td>
                  <td className={`${td} text-center`}>{sc ? <ScoreChip v={sc.skin} /> : ''}</td>
                  <td className={`${td} text-center`}>{sc ? <ScoreChip v={sc.shape} /> : ''}</td>
                  <td className={`${td} ${wide} text-slate-600 text-xs`}>{e.who ? workerLabel(e.who) : ''}</td>
                </tr>
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
