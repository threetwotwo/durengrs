import React, { useMemo } from 'react';
import { AlertTriangle, ChevronRight, Info } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { currentGrades, type Grade } from '../lib/grading';
import { boardUrl, failedUrl, fruitsUrl, treeUrl } from '../lib/router';
import { type Group, GRADES, type SeasonSummary, seasonSummary } from '../lib/seasonSummary';
import { formatShortDate, todayStr } from '../lib/treatments';
import { Link } from './Link';
import { useVarietyName } from './useFruits';

/** This season's batch and rejects (lib/seasonSummary), for the whole farm or one block. */
export function useSeasonSummary(block?: string): SeasonSummary {
  const { harvests, treeGrades, fruitFeedback, allTrees } = useFarm();
  return useMemo(() => {
    const trees = new Map(allTrees.map((x) => [x.id, { variety: x.variant, block: x.block }]));
    const now = currentGrades(treeGrades);
    return seasonSummary({ harvests, treeGrades, feedback: fruitFeedback, trees, treeGrade: (id) => now.get(id)?.total.grade, today: todayStr(), block });
  }, [harvests, treeGrades, fruitFeedback, allTrees, block]);
}

/** The grade medals' colours (HarvestBits GradeTag), as flat bar segments. */
export const GRADE_FILL: Record<Grade, string> = {
  high: 'bg-[#e6c14d]',
  midhigh: 'bg-[#d9c78f]',
  mid: 'bg-[#b9c2cd]',
  low: 'bg-[#c98a56]',
  ungraded: 'bg-slate-100',
};

export const pct = (r?: number, digits = 0) => (r === undefined ? '—' : `${(r * 100).toLocaleString(undefined, { maximumFractionDigits: digits })}%`);
const rateTone = (r?: number) => (r === undefined || r === 0 ? 'text-slate-500' : r >= 0.2 ? 'text-rose-700' : r >= 0.1 ? 'text-amber-700' : 'text-slate-800');

const QcGradeBar: React.FC<{ grades: Record<Grade, number> }> = ({ grades }) => {
  const { t } = useT();
  const total = GRADES.reduce((n, g) => n + grades[g], 0);
  if (!total) return null;
  return (
    <span className="flex h-2 w-full min-w-16 rounded-full overflow-hidden bg-slate-100" role="img" aria-label={GRADES.filter((g) => grades[g]).map((g) => `${t(`qc.grade.${g}`)} ${grades[g]}`).join(', ')}>
      {GRADES.map((g) => (grades[g] ? <span key={g} className={GRADE_FILL[g]} style={{ width: `${(grades[g] / total) * 100}%` }} /> : null))}
    </span>
  );
};

/** A tile that opens its detail page. */
export const Tile: React.FC<{ to: string; label: string; value: React.ReactNode; sub?: React.ReactNode; tone?: string }> = ({ to, label, value, sub, tone = 'text-slate-900' }) => (
  <Link to={to} className="group block p-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100">
    <span className="flex items-center gap-1 text-xs font-medium text-slate-500">
      {label}
      <ChevronRight className="w-3.5 h-3.5 ml-auto text-slate-300 group-hover:text-slate-500" aria-hidden />
    </span>
    <span className={`block mt-1 text-2xl font-bold tabular leading-tight ${tone}`}>{value}</span>
    {sub && <span className="block mt-0.5 text-xs text-slate-500 tabular">{sub}</span>}
  </Link>
);

const H3: React.FC<{ children: React.ReactNode; more?: { to: string; label: string } }> = ({ children, more }) => (
  <div className="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
    <h3 className="text-sm font-bold text-slate-900">{children}</h3>
    {more && (
      <Link to={more.to} className="text-xs font-semibold text-emerald-800 hover:underline">
        {more.label}
      </Link>
    )}
  </div>
);

/**
 * Panen page: "Ringkasan musim ini". Tiles (fruits, weight, trees, graded by the shop, rejects, reject rate), then by
 * variety, by week, by block; why fruits failed and how long they sat; trees to watch; and a note on the data. Every
 * tile and row opens its detail: the fruits table filtered, the Buah gagal page filtered, or the tree.
 */
export const SeasonSummarySection: React.FC<{ block?: string }> = ({ block }) => {
  const { t, locale } = useT();
  const s = useSeasonSummary(block);
  const variety = useVarietyName();
  const n = (x: number) => Math.round(x).toLocaleString(locale);
  const kg = (x: number) => (x >= 1000 ? `${(x / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} t` : `${n(x)} kg`);
  const avg = (g: Group) => (g.weighed ? `${(g.kg / g.weighed).toLocaleString(locale, { maximumFractionDigits: 2 })} kg` : '—');
  const T = s.total;
  if (!T.fruits && !T.failed) return null;
  const blk = block || null;
  const maxWeek = Math.max(1, ...s.byWeek.map((w) => w.fruits));
  const maxReason = Math.max(1, ...s.reasons.map((r) => r.n));
  const shelfTotal = s.shelf.reduce((a, b) => a + b.n, 0);

  const table = (rows: Group[], label: (g: Group) => React.ReactNode, link: (g: Group) => string, failLink: (g: Group) => string) => (
    <ul className="divide-y divide-slate-100 border-t border-slate-100">
      {rows.map((g) => (
        <li key={g.key} className="relative grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,10rem)_4.5rem_5rem_5rem_minmax(0,1fr)_5.5rem] items-center gap-x-3 gap-y-1 px-4 py-2.5 hover:bg-slate-50">
          <Link to={link(g)} className="font-semibold text-slate-900 truncate after:absolute after:inset-0">
            {label(g)}
          </Link>
          <span className="sm:hidden justify-self-end text-sm tabular text-slate-700">{n(g.fruits)} {t('hv2.fruit')}</span>
          <span className="hidden sm:block text-sm tabular text-slate-800 text-right">{n(g.fruits)}</span>
          <span className="hidden sm:block text-sm tabular text-slate-600 text-right">{kg(g.kg)}</span>
          <span className="hidden sm:block text-sm tabular text-slate-600 text-right">{avg(g)}</span>
          <span className="col-span-2 sm:col-span-1 flex items-center">
            <QcGradeBar grades={g.grades} />
          </span>
          <span className="sm:hidden text-xs text-slate-500 tabular">{kg(g.kg)} · {t('ss.avg', { kg: avg(g) })}</span>
          <Link
            to={failLink(g)}
            className={`relative z-10 justify-self-end text-sm tabular font-semibold hover:underline ${rateTone(g.rate)}`}
            aria-label={t('ss.failedOf', { n: g.failed, total: g.fruits })}
          >
            {g.failed ? (
              <>
                {pct(g.rate, 1)} <span className="font-normal text-slate-500">· {g.failed}</span>
              </>
            ) : (
              <span className="font-normal text-slate-400">{t('ss.noFails')}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
  const head = (
    <div className="hidden sm:grid grid-cols-[minmax(0,10rem)_4.5rem_5rem_5rem_minmax(0,1fr)_5.5rem] gap-x-3 px-4 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
      <span />
      <span className="text-right">{t('ss.col.fruits')}</span>
      <span className="text-right">{t('ss.col.kg')}</span>
      <span className="text-right">{t('ss.col.avg')}</span>
      <span>{t('ss.col.grades')}</span>
      <span className="text-right">{t('ss.col.rate')}</span>
    </div>
  );

  return (
    <section aria-labelledby="ss-h" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="ss-h" className="text-sm font-bold text-slate-900">{t('ss.title')}</h2>
        <p className="text-xs text-slate-500 tabular">{t('ss.since', { d: formatShortDate(s.since), n: s.harvestDays })}</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Tile to={fruitsUrl({ block: blk })} label={t('ss.fruits')} value={n(T.fruits)} sub={t('ss.treesN', { n: T.trees })} />
        <Tile to={fruitsUrl({ block: blk, sort: 'weight', dir: 'desc' })} label={t('ss.kg')} value={kg(T.kg)} sub={t('ss.avg', { kg: avg(T) })} />
        <Tile to={boardUrl()} label={t('ss.sampled')} value={n(T.sampled)} sub={T.sampled ? t('ss.sampled.sub', { p: pct(T.sampled / T.fruits), low: pct(T.sampledLow / T.sampled) }) : t('ss.sampled.none')} />
        <Tile to={fruitsUrl({ block: blk, grade: 'low' })} label={t('ss.gradedLow')} value={n(T.grades.low)} sub={t('ss.ofFruits', { p: pct(T.grades.low / T.fruits) })} />
        <Tile to={failedUrl({ block: blk })} label={t('ss.failed')} value={n(T.failed)} sub={s.unmatched ? t('ss.unmatched', { n: s.unmatched }) : t('ss.failed.sub')} tone={T.failed ? 'text-rose-700' : 'text-slate-900'} />
        <Tile to={failedUrl({ block: blk })} label={t('ss.rate')} value={pct(T.rate, 1)} sub={t('ss.failedOf', { n: T.failed, total: n(T.fruits) })} tone={rateTone(T.rate)} />
      </div>

      {s.firstReport && s.firstReport > s.since && (
        <p className="flex gap-2 p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950">
          <Info className="w-4 h-4 shrink-0 text-sky-700" aria-hidden />
          <span>{t('ss.note', { d: formatShortDate(s.firstReport), low: pct(T.sampled ? T.sampledLow / T.sampled : undefined) })}</span>
        </p>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <H3>{t('ss.byVariety')}</H3>
        {head}
        {table(
          s.byVariety,
          (g) => (g.key === '—' ? t('ss.noVariety') : variety(g.key)),
          (g) => fruitsUrl({ block: blk, variant: g.key === '—' ? null : g.key }),
          (g) => failedUrl({ block: blk, variant: g.key === '—' ? null : g.key })
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <H3>{t('ss.byWeek')}</H3>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {s.byWeek.map((w) => (
              <li key={w.n}>
                <Link to={w.days.length ? fruitsUrl({ block: blk, day: w.days.join(',') }) : failedUrl({ block: blk })} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <span className="text-sm">
                    <span className="block font-semibold text-slate-900">{t('ss.weekN', { n: w.n })}</span>
                    <span className="block text-[11px] text-slate-500 tabular">{formatShortDate(w.from)}</span>
                  </span>
                  <span className="flex flex-col gap-1">
                    <span className="flex h-3 rounded bg-slate-100 overflow-hidden">
                      <span className="bg-emerald-500" style={{ width: `${((w.fruits - Math.min(w.failed, w.fruits)) / maxWeek) * 100}%` }} />
                      <span className="bg-rose-500" style={{ width: `${(Math.min(w.failed, w.fruits) / maxWeek) * 100}%` }} />
                    </span>
                    <span className="text-[11px] text-slate-500 tabular">
                      {n(w.fruits)} {t('hv2.fruit')} · {kg(w.kg)}
                    </span>
                  </span>
                  <span className={`text-sm font-semibold tabular text-right w-16 ${rateTone(w.rate)}`}>{w.failed ? pct(w.rate, 1) : '—'}</span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="px-4 py-2 text-[11px] text-slate-500 flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />{t('ss.legend.ok')}</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />{t('ss.legend.failed')}</span>
          </p>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <H3 more={s.reports.length ? { to: failedUrl({ block: blk }), label: t('ss.allReports', { n: s.reports.length }) } : undefined}>{t('ss.reasons')}</H3>
            {s.reasons.length ? (
              <ul className="px-4 pb-3 space-y-1.5">
                {s.reasons.map((r) => (
                  <li key={r.reason}>
                    <Link to={failedUrl({ block: blk, reason: r.reason })} className="grid grid-cols-[7.5rem_minmax(0,1fr)_2rem] items-center gap-2 py-1 rounded hover:bg-slate-50">
                      <span className="text-sm text-slate-800 truncate">{t(`qcf.r.${r.reason}`)}</span>
                      <span className="h-2.5 rounded bg-slate-100 overflow-hidden">
                        <span className="block h-full bg-rose-400" style={{ width: `${(r.n / maxReason) * 100}%` }} />
                      </span>
                      <span className="text-sm font-semibold tabular text-right text-slate-800">{r.n}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 pb-4 text-sm text-slate-500">{t('ss.noReports')}</p>
            )}
          </div>

          {shelfTotal > 0 && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <H3>
                {t('ss.shelf')} {s.avgShelf !== undefined && <span className="font-normal text-slate-500">· {t('ss.shelf.avg', { n: s.avgShelf.toLocaleString(locale, { maximumFractionDigits: 1 }) })}</span>}
              </H3>
              <ul className="grid grid-cols-4 gap-2 px-4 pb-4">
                {s.shelf.map((b) => (
                  <li key={b.bin}>
                    <Link to={failedUrl({ block: blk, shelf: b.bin })} className="block text-center p-2 rounded-lg border border-slate-200 hover:bg-slate-50">
                      <span className="block text-lg font-bold tabular text-slate-900">{b.n}</span>
                      <span className="block text-[11px] text-slate-500">{t('ss.shelf.bin', { b: b.bin })}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {!block && s.byBlock.length > 1 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <H3>{t('ss.byBlock')}</H3>
          {head}
          {table(
            s.byBlock,
            (g) => t('common.blockN', { n: g.key }),
            (g) => fruitsUrl({ block: g.key }),
            (g) => failedUrl({ block: g.key })
          )}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <H3>{t('ss.watch')}</H3>
        {s.watch.length ? (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {s.watch.map((w) => (
              <li key={w.treeId}>
                <Link to={treeUrl(w.treeId)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <span className="w-12 font-mono font-bold text-slate-900">{w.treeId}</span>
                  <span className="min-w-0 flex-1 text-sm text-slate-600 truncate">
                    {variety(w.variety)} · {t('ss.watch.line', { failed: w.failed, fruits: w.fruits })}
                  </span>
                  {w.recheck && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold">
                      <AlertTriangle className="w-3 h-3" aria-hidden />
                      {t('tq.recheck')}
                    </span>
                  )}
                  <span className={`text-sm font-semibold tabular ${rateTone(w.rate)}`}>{pct(w.rate)}</span>
                  <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-4 pb-4 text-sm text-slate-500">{t('ss.watch.none')}</p>
        )}
      </div>
    </section>
  );
};
