import React, { useMemo } from 'react';
import { AlertTriangle, ArrowLeft, ChevronRight, Pencil, Search, X } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { currentGrades } from '../lib/grading';
import { failedUrl, fruitUrl, goBack, qcFailUrl, treeUrl, useQueryParams } from '../lib/router';
import { SHELF_BINS, type ShelfBin, shelfBin } from '../lib/seasonSummary';
import { formatShortDate } from '../lib/treatments';
import { FAIL_REASONS, type FailReason, type FruitFeedback, shelfDays } from '../shared/harvestWindow';
import { GradeTag } from './HarvestBits';
import { Link } from './Link';
import { inputCls } from './PageHeader';
import { Thumbs, useFailLink, useTreeKpis } from './QualityBits';
import { Tile, pct, useSeasonSummary } from './SeasonSummary';
import { useVarietyName } from './useFruits';

const code = (c?: string) => (c ? c.replace(/^(.+)-\d{4}(\d{4})-(\d+)$/, '$1-$2-$3') : '');

/** A report's pick day, block and variety: from its fruit when matched, else from what was reported and its tree. */
function useReportFacts() {
  const { harvests, allTrees } = useFarm();
  return useMemo(() => {
    const byId = new Map(harvests.map((h) => [h.id, h]));
    const trees = new Map(allTrees.map((x) => [x.id, x]));
    return (r: FruitFeedback) => {
      const h = r.fruitKey ? byId.get(r.fruitKey.split('/')[0]) : undefined;
      const tree = trees.get(r.treeId);
      const pick = h?.date || r.pickDate;
      const item = h && r.fruitKey ? h.items?.[Number(r.fruitKey.split('/')[1])] : undefined;
      return {
        pick,
        block: h?.block || tree?.block,
        variety: h?.variant || r.variety || tree?.variant,
        weightG: r.weightG || item?.weightG,
        code: r.fruitCode || item?.code,
        shelf: shelfDays(pick, r.openedDate),
      };
    };
  }, [harvests, allTrees]);
}

const Chip: React.FC<{ on: boolean; onClick: () => void; children: React.ReactNode }> = ({ on, onClick, children }) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`shrink-0 min-h-9 px-3 rounded-full border text-sm font-semibold ${on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}
  >
    {children}
  </button>
);

/**
 * Buah gagal (#/harvest/gagal): every store reject this season, for the owner. Tiles (reports, reject rate, trees,
 * days to opening), filters (reason, variety, block, days to opening, tree; all in the address, so the season
 * summary's rows open it filtered), and the reports, each opening its own page.
 */
export const FailedPage: React.FC = () => {
  const { t, locale } = useT();
  const [params, setParams] = useQueryParams();
  const variety = useVarietyName();
  const facts = useReportFacts();
  const reason = (FAIL_REASONS as readonly string[]).includes(params.get('reason') || '') ? (params.get('reason') as FailReason) : '';
  const variant = params.get('variant') || '';
  const block = params.get('block') || '';
  const shelf = (SHELF_BINS as readonly string[]).includes(params.get('shelf') || '') ? (params.get('shelf') as ShelfBin) : '';
  const q = (params.get('q') || '').trim().toUpperCase();
  const s = useSeasonSummary(block || undefined);
  const rows = useMemo(() => s.reports.map((r) => ({ r, f: facts(r) })), [s.reports, facts]);
  const varieties = [...new Set(rows.map((x) => x.f.variety).filter((v): v is string => !!v))].sort();
  const shown = rows.filter(
    ({ r, f }) =>
      (!reason || r.reasons.includes(reason)) &&
      (!variant || f.variety === variant) &&
      (!shelf || (f.shelf !== undefined && shelfBin(f.shelf) === shelf)) &&
      (!q || r.treeId.toUpperCase().startsWith(q) || (f.code || '').toUpperCase().includes(q))
  );
  const filtered = !!(reason || variant || shelf || q);
  const T = s.total;
  const treesHit = new Set(shown.map((x) => x.r.treeId)).size;
  const shelfKnown = shown.filter((x) => x.f.shelf !== undefined);
  const avgShelf = shelfKnown.length ? shelfKnown.reduce((a, x) => a + x.f.shelf!, 0) / shelfKnown.length : undefined;
  const v = variant ? s.byVariety.find((g) => g.key === variant) : undefined;
  const rateGroup = v || T;

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => goBack('/harvest')} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 min-h-9">
        <ArrowLeft className="w-4 h-4" />
        {t('hp.title')}
      </button>
      <div>
        <h1 className="text-xl font-bold text-slate-900">{t('fg.title')}</h1>
        <p className="mt-1 text-sm text-slate-600">{t('fg.desc', { d: formatShortDate(s.since) })}</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tile to={failedUrl({ block: block || null })} label={t('fg.reports')} value={shown.length.toLocaleString(locale)} sub={filtered ? t('fg.ofAll', { n: rows.length }) : undefined} tone="text-rose-700" />
        <Tile
          to={failedUrl({ block: block || null, variant: variant || null })}
          label={variant ? t('fg.rateOf', { v: variety(variant) }) : t('ss.rate')}
          value={pct(rateGroup.rate, 1)}
          sub={t('ss.failedOf', { n: rateGroup.failed, total: rateGroup.fruits.toLocaleString(locale) })}
        />
        <Tile to="/grades" label={t('fg.treesHit')} value={treesHit} sub={t('fg.watchN', { n: s.watch.length })} />
        <Tile to={failedUrl({ block: block || null, shelf: '8+' })} label={t('fg.avgShelf')} value={avgShelf === undefined ? '—' : t('fg.days', { n: avgShelf.toLocaleString(locale, { maximumFractionDigits: 1 }) })} />
      </div>

      <div className="space-y-2">
        <label className="relative block sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden />
          <input value={params.get('q') || ''} onChange={(e) => setParams({ q: e.target.value })} placeholder={t('fg.search')} aria-label={t('fg.search')} className={`${inputCls} pl-9 uppercase placeholder:normal-case`} />
        </label>
        <div role="group" aria-label={t('fg.reason')} className="flex gap-1.5 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap [scrollbar-width:none]">
          <Chip on={!reason} onClick={() => setParams({ reason: null })}>{t('fg.allReasons')}</Chip>
          {s.reasons.map((x) => (
            <Chip key={x.reason} on={reason === x.reason} onClick={() => setParams({ reason: reason === x.reason ? null : x.reason })}>
              {t(`qcf.r.${x.reason}`)} <span className="opacity-60 tabular">{x.n}</span>
            </Chip>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 sm:flex-wrap [scrollbar-width:none]">
          {varieties.length > 1 &&
            varieties.map((x) => (
              <Chip key={x} on={variant === x} onClick={() => setParams({ variant: variant === x ? null : x })}>
                {variety(x)}
              </Chip>
            ))}
          {SHELF_BINS.map((b) => (
            <Chip key={b} on={shelf === b} onClick={() => setParams({ shelf: shelf === b ? null : b })}>
              {t('ss.shelf.bin', { b })}
            </Chip>
          ))}
          {block && <Chip on onClick={() => setParams({ block: null })}>{t('common.blockN', { n: block })} ×</Chip>}
        </div>
        {filtered && (
          <button type="button" onClick={() => setParams({ reason: null, variant: null, shelf: null, q: null })} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-slate-900">
            <X className="w-4 h-4" /> {t('fg.clear')}
          </button>
        )}
      </div>

      {shown.length ? (
        <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {shown.map(({ r, f }) => (
            <li key={r.id}>
              <ReportRow r={r} f={f} variety={variety(f.variety)} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-6 text-center bg-white rounded-xl border border-slate-200 text-sm text-slate-600">{rows.length ? t('fg.none') : t('ss.noReports')}</p>
      )}
      {s.firstReport && <p className="text-xs text-slate-500">{t('fg.since', { d: formatShortDate(s.firstReport) })}</p>}
    </div>
  );
};

type Facts = ReturnType<ReturnType<typeof useReportFacts>>;

const ReportRow: React.FC<{ r: FruitFeedback; f: Facts; variety: string }> = ({ r, f, variety }) => {
  const { t, locale } = useT();
  const link = useFailLink();
  const photo = r.photos?.[0];
  return (
    <Link to={link(r.id)} className="flex items-start gap-3 px-3.5 py-3 hover:bg-slate-50 active:bg-slate-100">
      {photo ? <img src={photo.thumb || photo.url} alt="" loading="lazy" className="w-14 h-14 rounded-lg object-cover border border-slate-200 shrink-0" /> : <span className="w-14 h-14 rounded-lg bg-rose-50 border border-rose-100 shrink-0" />}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2 flex-wrap">
          <strong className="font-mono text-base text-slate-900">{r.treeId}</strong>
          <span className="text-sm text-slate-600">{variety}</span>
          <span className={`text-xs text-slate-500 ${f.code ? 'font-mono' : 'italic'}`}>{f.code ? code(f.code) : t('fg.noCode')}</span>
        </span>
        <span className="block text-xs text-slate-500 tabular">
          {t('qcf.opened')} {formatShortDate(r.openedDate)}
          {f.pick ? ` · ${t('qcf.picked')} ${formatShortDate(f.pick)}` : ''}
          {f.shelf !== undefined ? ` · ${t('fg.days', { n: f.shelf })}` : ''}
          {f.weightG ? ` · ${Math.round(f.weightG).toLocaleString(locale)} g` : ''}
        </span>
        <span className="mt-1 flex flex-wrap gap-1">
          {r.reasons.map((x) => (
            <span key={x} className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 text-[11px] font-semibold">{t(`qcf.r.${x}`)}</span>
          ))}
        </span>
      </span>
      <ChevronRight className="w-4 h-4 mt-1 text-slate-400 shrink-0" aria-hidden />
    </Link>
  );
};

/**
 * One failed fruit's report (#/harvest/gagal/<id>; the shop's #/qc/gagal/r/<id>): photos large, why, the note,
 * the fruit (code, weight, picked, opened, days between), its tree (grade, this season's fails), who reported it,
 * and the tree's other reports. The owner's page links the tree and fruit; the shop's lets them edit it.
 */
export const FailDetail: React.FC<{ id: string; shop?: boolean }> = ({ id, shop }) => {
  const { t, locale } = useT();
  const { fruitFeedback, treeGrades } = useFarm();
  const variety = useVarietyName();
  const facts = useReportFacts();
  const kpis = useTreeKpis();
  const link = useFailLink();
  const r = fruitFeedback.find((x) => x.id === id);
  if (!r)
    return (
      <div className={shop ? 'p-4' : ''}>
        {!shop && (
          <Link to={failedUrl()} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 min-h-9">
            <ArrowLeft className="w-4 h-4" /> {t('fg.title')}
          </Link>
        )}
        <p className="mt-2 p-6 bg-white rounded-xl border border-slate-200 text-sm text-slate-600 text-center">{t('fd.notFound')}</p>
      </div>
    );
  const f = facts(r);
  const grade = currentGrades(treeGrades).get(r.treeId.toUpperCase());
  const k = kpis.get(r.treeId);
  const others = fruitFeedback.filter((x) => x.treeId === r.treeId && x.id !== r.id).sort((a, b) => b.openedDate.localeCompare(a.openedDate));
  const row = (label: string, value: React.ReactNode) =>
    value === undefined || value === null || value === '' ? null : (
      <div className="flex justify-between gap-3 py-2">
        <dt className="text-sm text-slate-500">{label}</dt>
        <dd className="text-sm font-semibold text-slate-900 text-right tabular">{value}</dd>
      </div>
    );
  const editTo = f.code ? qcFailUrl(f.code) : undefined;

  return (
    <div className={`space-y-4 ${shop ? 'px-4 pt-4' : ''}`}>
      {!shop && (
        <button type="button" onClick={() => goBack(failedUrl())} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 min-h-9">
          <ArrowLeft className="w-4 h-4" />
          {t('fg.title')}
        </button>
      )}
      <div className="flex items-start gap-3 flex-wrap">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wide text-rose-700">{t('qcf.failed')}</p>
          <h1 className="text-2xl font-bold text-slate-900">
            <span className="font-mono">{r.treeId}</span> <span className="text-lg font-semibold text-slate-600">{variety(f.variety)}</span>
          </h1>
          <p className={`text-sm text-slate-500 ${f.code ? 'font-mono' : 'italic'}`}>{f.code ? code(f.code) : t('fg.noCode')}</p>
        </div>
        {shop && editTo && (
          <Link to={editTo} className="min-h-10 px-3.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5">
            <Pencil className="w-4 h-4" /> {t('fd.edit')}
          </Link>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {r.reasons.map((x) => (
          <span key={x} className="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 text-sm font-semibold">{t(`qcf.r.${x}`)}</span>
        ))}
      </div>
      {r.note && <p className="p-3 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 whitespace-pre-wrap">{r.note}</p>}
      {r.photos?.length ? <Thumbs photos={r.photos} size="lg" /> : <p className="text-sm text-slate-500">{t('fd.noPhotos')}</p>}

      <div className="grid sm:grid-cols-2 gap-3">
        <section aria-labelledby="fd-fruit" className="bg-white rounded-xl border border-slate-200 px-4 py-3">
          <h2 id="fd-fruit" className="text-sm font-bold text-slate-900">{t('fd.fruit')}</h2>
          <dl className="divide-y divide-slate-100">
            {row(t('fd.picked'), f.pick ? formatShortDate(f.pick) : undefined)}
            {row(t('fd.opened'), formatShortDate(r.openedDate))}
            {row(t('fd.shelf'), f.shelf !== undefined ? t('fg.days', { n: f.shelf }) : undefined)}
            {row(t('fd.weight'), f.weightG ? `${Math.round(f.weightG).toLocaleString(locale)} g` : undefined)}
            {row(t('common.block'), f.block)}
            {row(t('fd.by'), r.by)}
            {row(t('fd.at'), r.at ? new Date(r.at).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : undefined)}
          </dl>
          {!shop && f.code && (
            <Link to={fruitUrl(f.code)} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline min-h-9">
              {t('fd.openFruit')} <ChevronRight className="w-4 h-4" />
            </Link>
          )}
        </section>

        <section aria-labelledby="fd-tree" className="bg-white rounded-xl border border-slate-200 px-4 py-3">
          <h2 id="fd-tree" className="text-sm font-bold text-slate-900 flex items-center gap-2">
            {t('fd.tree', { tree: r.treeId })}
            {k?.recheck && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold">
                <AlertTriangle className="w-3 h-3" /> {t('tq.recheck')}
              </span>
            )}
          </h2>
          <dl className="divide-y divide-slate-100">
            {row(t('fd.grade'), grade ? <GradeTag grade={grade.total.grade} pct={grade.total.complete ? grade.total.pct : undefined} /> : <GradeTag grade="ungraded" />)}
            {row(t('fd.picked.season'), k ? k.picked.toLocaleString(locale) : undefined)}
            {row(t('fd.failed.season'), k ? `${k.failed} · ${pct(k.rate)}` : undefined)}
          </dl>
          {!shop && (
            <Link to={treeUrl(r.treeId)} className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-emerald-800 hover:underline min-h-9">
              {t('fd.openTree')} <ChevronRight className="w-4 h-4" />
            </Link>
          )}
        </section>
      </div>

      {others.length > 0 && (
        <section aria-labelledby="fd-others">
          <h2 id="fd-others" className="text-sm font-bold text-slate-900">
            {t('fd.others', { tree: r.treeId })} <span className="font-normal text-slate-500">· {others.length}</span>
          </h2>
          <ul className="mt-2 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {others.map((x) => (
              <li key={x.id}>
                <Link to={link(x.id)} className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-slate-50">
                  <span className="text-sm text-slate-500 tabular w-16 shrink-0">{formatShortDate(x.openedDate)}</span>
                  <span className="flex flex-wrap gap-1 min-w-0 flex-1">
                    {x.reasons.map((y) => (
                      <span key={y} className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 text-[11px] font-semibold">{t(`qcf.r.${y}`)}</span>
                    ))}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
