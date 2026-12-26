import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Search } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { navigate, qcFailUrl, qcUrl, storeUrl, useRoute } from '../lib/router';
import type { Ripeness } from '../shared/harvestWindow';
import { FailForm, FailList } from './QcFailed';
import { FailDetail } from './FailedPage';
import { StoreStockPage } from './StoreStockPage';
import { saveTreeGrade } from '../lib/fieldData';
import { CRITERIA, MGMT, type QcKey, currentScores, sampleTotal } from '../lib/grading';
import type { FruitRow } from '../lib/fruits';
import { addDays, formatShortDate, todayStr } from '../lib/treatments';
import type { ReportPhoto } from '../types';
import { GradeTag, ScoreChip } from './HarvestBits';
import { LanguageToggle } from './Header';
import { SignOutButton } from './SignIn';
import { Link } from './Link';
import { inputCls } from './PageHeader';
import { QcPhotos, SaveButton, type SaveState, ScoreSlider } from './QcBits';
import { useFruits, useVarietyName } from './useFruits';
import { compareTreeIds } from '../shared/treeOrder';

/** How far back fruits wait for grading. */
const DAYS = 14;
const sampleId = (f: FruitRow) => `${f.harvest.id}-${f.index}`;
const shortCode = (code: string) => code.replace(/-\d{4}(\d{4})-/, '-$1-');
const NAME_KEY = 'cilowong.qc.by';
const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
};
const KEBUN = CRITERIA.filter((c) => c.from);

/**
 * The shop team's page (#/qc), on its own, two tabs. Nilai buah: the fruits picked in the last two weeks that nobody
 * has graded, the trees with no grade yet first; tap one, open the fruit, score the six shop criteria (the farm
 * team's three come from Laporan PANEN) and its ripeness, save; the fruit's grading grades its tree
 * (lib/grading.ts). Buah gagal (#/qc/gagal): a fruit that turned out a reject in the store (QcFailed.tsx).
 */
export const QcStationPage: React.FC<{ fruitKey: string | null; fail?: boolean; failId?: string | null; store?: boolean }> = ({ fruitKey, fail, failId, store }) => {
  const sub = fruitKey || failId;
  const { t } = useT();
  // Came from the Panen page or a fruit's page (admins): back there after saving, else to the list.
  const cameFrom = useRoute().params.get('from');
  const back = cameFrom && cameFrom.startsWith('/') && !cameFrom.startsWith('//') ? cameFrom : fail ? qcFailUrl() : qcUrl();
  const fruits = useFruits();
  const { treeGrades, fruitFeedback } = useFarm();
  const graded = useMemo(() => new Map(treeGrades.map((g) => [g.id, g])), [treeGrades]);
  const failed = useMemo(() => new Set(fruitFeedback.map((x) => x.fruitKey).filter(Boolean)), [fruitFeedback]);
  const from = addDays(todayStr(), -DAYS);
  const recent = useMemo(() => fruits.filter((f) => f.date >= from && f.treeId), [fruits, from]);
  const f = fruitKey && !fruitKey.startsWith('tree:') ? fruits.find((x) => x.key === fruitKey) : undefined;
  const week = addDays(todayStr(), -7);
  const failedThisWeek = fruitFeedback.filter((x) => x.openedDate >= week).length;
  const tabs = [
    ['grade', qcUrl(), t('qcs.tab.grade')],
    ['fail', qcFailUrl(), failedThisWeek ? `${t('qcs.tab.fail')} · ${failedThisWeek}` : t('qcs.tab.fail')],
    ['store', storeUrl(true), t('ss2.tab')],
  ] as const;
  const current = store ? 'store' : fail ? 'fail' : 'grade';

  return (
    <div className="max-w-2xl mx-auto pb-10">
      <header className="sticky top-0 z-20 bg-slate-900 text-white">
        <div className="flex items-center gap-2 h-14 px-4">
          {sub ? (
            <Link to={back} replace className="-ml-2 p-2 rounded-lg hover:bg-slate-800" aria-label={t('qcs.back')}>
              <ArrowLeft className="w-5 h-5" />
            </Link>
          ) : null}
          <h1 className="font-bold text-base mr-auto">{sub ? (fail ? t('qcs.tab.fail') : t('qcs.tab.grade')) : t('qcs.title')}</h1>
          <LanguageToggle />
          <SignOutButton className="-mr-2 p-2 rounded-lg hover:bg-slate-800" />
        </div>
        {!sub && (
          <nav aria-label={t('qcs.title')} className="flex px-2">
            {tabs.map(([id, to, label]) => {
              const on = current === id;
              return (
                <Link
                  key={to}
                  to={to}
                  replace
                  aria-current={on ? 'page' : undefined}
                  className={`flex-1 text-center py-2.5 text-sm font-semibold border-b-[3px] transition-colors ${on ? (id === 'fail' ? 'border-rose-400 text-white' : id === 'store' ? 'border-sky-400 text-white' : 'border-emerald-400 text-white') : 'border-transparent text-slate-400 hover:text-slate-200'}`}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>
      {store ? (
        <StoreStockPage shop />
      ) : fail ? (
        failId ? (
          <FailDetail key={failId} id={failId} shop />
        ) : fruitKey ? (
          f || fruitKey.startsWith('tree:') ? (
            <FailForm key={fruitKey} fruit={f} treeId={f ? String(f.treeId) : fruitKey.slice(5)} />
          ) : (
            <p className="m-4 p-6 bg-white rounded-xl border border-slate-200 text-sm text-slate-600 text-center">{t('qcs.notFound')}</p>
          )
        ) : (
          <FailList fruits={fruits} />
        )
      ) : fruitKey ? (
        f ? (
          <GradeFruit key={f.key} f={f} existing={graded.get(sampleId(f))} back={back} />
        ) : (
          <p className="m-4 p-6 bg-white rounded-xl border border-slate-200 text-sm text-slate-600 text-center">{t('qcs.notFound')}</p>
        )
      ) : (
        <FruitList fruits={recent} all={fruits} graded={graded} failed={failed} />
      )}
    </div>
  );
};

/** The fruits waiting: trees with no grade first, then new fruits of graded trees; the ones done this fortnight folded. */
/**
 * The fruits, two views: Belum dinilai (the last two weeks' fruits nobody graded, trees with no grade first) and
 * Sudah dinilai (graded ones, each with Nilai ulang). A search (tree or fruit code) looks through the whole season.
 */
const FruitList: React.FC<{ fruits: FruitRow[]; all: FruitRow[]; graded: Map<string, any>; failed: Set<string | undefined> }> = ({ fruits, all, graded, failed }) => {
  const { t } = useT();
  // Trees in order (A2, A10, B1); a tree's fruits newest first.
  const newest = (a: FruitRow, b: FruitRow) => compareTreeIds(a.treeId, b.treeId) || b.date.localeCompare(a.date) || a.key.localeCompare(b.key, undefined, { numeric: true });
  const [[flash, flashKey]] = useState(() => {
    try {
      const v = [sessionStorage.getItem('cilowong.qc.saved'), sessionStorage.getItem('cilowong.qc.savedKey')];
      sessionStorage.removeItem('cilowong.qc.saved');
      sessionStorage.removeItem('cilowong.qc.savedKey');
      return v;
    } catch {
      return [null, null];
    }
  });
  // Just saved a grading: open on Sudah dinilai, where it lights up.
  const [view, setView] = useState<'todo' | 'done'>(flashKey ? 'done' : 'todo');
  const [q, setQ] = useState('');
  const search = q.trim().toUpperCase().replace(/\s+/g, '');
  // Searching looks through the season; otherwise the last two weeks.
  const pool = search ? all.filter((f) => String(f.treeId || '').toUpperCase().startsWith(search) || (f.code || '').toUpperCase().includes(search)) : fruits;
  const isDone = (f: FruitRow) => graded.has(sampleId(f));
  // A fruit already reported failed needs no grading.
  const todo = pool.filter((f) => !isDone(f) && !failed.has(`${f.harvest.id}/${f.index}`)).sort(newest);
  const done = pool.filter(isDone).sort(newest);
  const noGrade = todo.filter((f) => !f.tg);
  const more = todo.filter((f) => f.tg);
  const seg = (k: 'todo' | 'done', label: string, n: number) => (
    <button
      type="button"
      role="tab"
      aria-selected={view === k}
      onClick={() => setView(k)}
      className={`flex-1 min-h-11 rounded-lg text-sm font-semibold transition-colors ${view === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
    >
      {label} <span className={`ml-1 tabular ${view === k ? 'text-slate-500' : 'text-slate-400'}`}>{n}</span>
    </button>
  );
  return (
    <div className="px-4 pt-4 space-y-4">
      {flash && (
        <p role="status" className="animate-pop flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-900">
          <Check className="w-4 h-4" />
          {flash}
        </p>
      )}
      <label className="relative block">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('qcs.search')}
          aria-label={t('qcs.search')}
          className={`${inputCls} pl-9 !h-12 text-base uppercase placeholder:normal-case`}
          autoCapitalize="characters"
        />
      </label>
      <div role="tablist" aria-label={t('qcs.tab.grade')} className="flex gap-1 p-1 rounded-xl bg-slate-200/70">
        {seg('todo', t('qcs.view.todo'), todo.length)}
        {seg('done', t('qcs.view.done'), done.length)}
      </div>
      {search && <p className="text-xs text-slate-500 -mt-1">{t('qcs.searchAll', { q: search })}</p>}
      {view === 'todo' ? (
        todo.length ? (
          <TreeGroups list={[...noGrade, ...more]} />
        ) : (
          <p className="p-6 bg-white rounded-xl border border-slate-200 text-sm text-slate-500 text-center">{search ? t('qcf.none') : t('qcs.allDone')}</p>
        )
      ) : done.length ? (
        <section>
          <p className="text-xs text-slate-500 mb-2">{t('qcs.done.hint')}</p>
          <Cards list={done} graded={graded} lit={flashKey} regrade />
        </section>
      ) : (
        <p className="p-6 bg-white rounded-xl border border-slate-200 text-sm text-slate-500 text-center">{t('qcf.none')}</p>
      )}
    </div>
  );
};

/**
 * Belum dinilai, by tree: one card per tree with its grade status in the header (no grade yet, highlighted; or its
 * grade now, which the newest fruit's grading replaces) and its fruits not yet graded under it. Trees with no grade
 * first, then the newest picks.
 */
const TreeGroups: React.FC<{ list: FruitRow[] }> = ({ list }) => {
  const { t, locale } = useT();
  const variety = useVarietyName();
  const day = (d: string) => (d === todayStr() ? t('fr.today') : d === addDays(todayStr(), -1) ? t('fr.yesterday') : formatShortDate(d));
  const groups = new Map<string, FruitRow[]>();
  for (const f of list) groups.set(String(f.treeId), [...(groups.get(String(f.treeId)) || []), f]);
  // Trees with no grade first, then the rest; each group in tree order (A2, A10, B1).
  const trees = [...groups.entries()].sort(([x, a], [y, b]) => Number(!!a[0].tg) - Number(!!b[0].tg) || compareTreeIds(x, y));
  return (
    <div className="space-y-3">
      {trees.map(([tree, fruits]) => {
        const tg = fruits[0].tg;
        return (
          <section key={tree} className={`bg-white rounded-xl border overflow-hidden ${tg ? 'border-slate-200' : 'border-emerald-300'}`}>
            <header className={`flex items-center gap-3 px-3.5 py-2.5 ${tg ? 'bg-slate-50' : 'bg-emerald-50'}`}>
              <span className="font-mono text-lg font-bold text-slate-900">{tree}</span>
              <span className="min-w-0 flex-1 text-sm font-semibold text-slate-700 truncate">{variety(fruits[0].variant) || '—'}</span>
              {tg ? (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 whitespace-nowrap">
                  {t('qcs.treeNow')} <GradeTag grade={tg.total.grade} />
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold whitespace-nowrap">{t('qcs.treeNoGrade')}</span>
              )}
            </header>
            <ul className="divide-y divide-slate-100">
              {fruits.map((f) => (
                <li key={f.key}>
                  <Link to={qcUrl(f.key)} className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50 active:bg-slate-100">
                    <span className="min-w-0 flex-1 text-sm text-slate-700 tabular">
                      <strong className="text-slate-900">{day(f.date)}</strong> · {f.code ? shortCode(f.code) : ''} · {Math.round(f.weightG).toLocaleString(locale)} g
                    </span>
                    <span className="shrink-0 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold">{t('gr.gradeBtn')}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

const Cards: React.FC<{ list: FruitRow[]; graded?: Map<string, any>; lit?: string | null; regrade?: boolean }> = ({ list, graded, lit, regrade }) => {
  const { t, locale } = useT();
  const variety = useVarietyName();
  const day = (d: string) => (d === todayStr() ? t('fr.today') : d === addDays(todayStr(), -1) ? t('fr.yesterday') : formatShortDate(d));
  return (
    <ul className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
      {list.map((f) => {
        const mine = graded?.get(sampleId(f));
        const total = mine ? sampleTotal(mine) : undefined;
        return (
          <li key={f.key}>
            <Link to={qcUrl(f.key)} className={`flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50 active:bg-slate-100 ${f.key === lit ? 'animate-flash' : ''}`}>
              <span className="w-14 shrink-0 font-mono text-lg font-bold text-slate-900">{f.treeId}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800 truncate">{variety(f.variant) || '—'}</span>
                <span className="block text-xs text-slate-500 tabular">
                  {day(f.date)} · {f.code ? shortCode(f.code) : ''} · {Math.round(f.weightG).toLocaleString(locale)} g
                </span>
                {/* Graded: its own grade, under the fruit; not yet: its tree's grade, muted (a hint, not this fruit's). */}
                {total ? (
                  <span className="block mt-1">
                    <GradeTag grade={total.grade} pct={total.complete ? total.pct : undefined} />
                    {mine?.by ? <span className="ml-1.5 text-[11px] text-slate-500">{t('qch.by', { who: mine.by })}</span> : null}
                  </span>
                ) : f.tg ? (
                  <span className="block mt-0.5 text-[11px] text-slate-400">{t('qcs.treeIs', { g: t(`qc.grade.${f.tg.total.grade}`) })}</span>
                ) : null}
              </span>
              {regrade ? (
                <span className="shrink-0 px-2.5 py-1.5 rounded-lg border border-sky-300 bg-sky-50 text-sky-900 text-xs font-bold">{t('gr.regradeBtn')}</span>
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
};

/** One fruit: what the farm team scored, the six shop sliders, photos, a note, who graded; the total and save. */
const GradeFruit: React.FC<{ f: FruitRow; existing?: import('../lib/grading').TreeGrade; back: string }> = ({ f, existing, back }) => {
  const { t, locale } = useT();
  const variety = useVarietyName();
  const tree = String(f.treeId || '').toUpperCase();
  const kebun: Partial<Record<QcKey, number>> = {};
  for (const c of KEBUN) {
    const v = f[c.from!];
    if (Number.isFinite(v) && v >= 1 && v <= 5) kebun[c.key] = v;
  }
  const start = useMemo(() => {
    const s = currentScores(existing?.qc);
    return Object.fromEntries(MGMT.filter((c) => s[c.key] !== undefined).map((c) => [c.key, s[c.key]])) as Partial<Record<QcKey, number>>;
  }, [existing]);
  const [qc, setQc] = useState(start);
  const [note, setNote] = useState(existing?.note || '');
  const [photos, setPhotos] = useState<ReportPhoto[]>(existing?.photos || []);
  const [uploading, setUploading] = useState(0);
  const [by, setBy] = useState(existing?.by || readName());
  const [ripeness, setRipeness] = useState<Ripeness | undefined>(existing?.ripeness);
  const [state, setState] = useState<SaveState>('idle');
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const total = sampleTotal({ qc: { ...kebun, ...qc } });
  const shopDone = MGMT.every((c) => qc[c.key] !== undefined);
  const save = async () => {
    setState('saving');
    try {
      const name = by.trim().slice(0, 40);
      try {
        if (name) localStorage.setItem(NAME_KEY, name);
      } catch {
        /* not kept: asked again next time */
      }
      await saveTreeGrade(sampleId(f), {
        treeId: tree,
        date: f.date,
        qc: { ...kebun, ...qc },
        by: name || undefined,
        note: note.trim().slice(0, 300) || undefined,
        photos: photos.length ? photos : undefined,
        fruitKey: `${f.harvest.id}/${f.index}`,
        fruitCode: f.code,
        weightG: Math.round(f.weightG),
        from: 'toko',
        ripeness,
      });
      try {
        const g = sampleTotal({ qc: { ...kebun, ...qc } });
        sessionStorage.setItem('cilowong.qc.saved', t('qcs.saved', { tree, grade: t(`qc.grade.${g.grade}`), pct: g.pct.toLocaleString(locale) }));
        sessionStorage.setItem('cilowong.qc.savedKey', f.key);
      } catch {
        /* no message, the list still shows it graded */
      }
      // The tick shows for a moment, then back to the list, where the fruit lights up under "Sudah dinilai".
      setState('saved');
      setTimeout(() => navigate(back, { replace: true }), 1100);
    } catch (e) {
      console.error('Shop grading save failed:', e);
      setState('error');
    }
  };

  return (
    <div>
      <div className="px-4 pt-4 pb-3 bg-white border-b border-slate-200">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-2xl font-bold text-slate-900">{tree}</span>
          <span className="text-base font-semibold text-slate-700">{variety(f.variant)}</span>
          {f.tg && <span className="ml-auto"><GradeTag grade={f.tg.total.grade} /></span>}
        </div>
        <p className="text-sm text-slate-500 tabular">
          {formatShortDate(f.date)} · {f.code ? shortCode(f.code) : ''} · {Math.round(f.weightG).toLocaleString(locale)} g
        </p>
        {!existing && f.tg && (
          <p className="mt-2 px-2 py-1 rounded-lg bg-slate-50 text-xs text-slate-700">
            {t('qcs.replaces.a')} <GradeTag grade={f.tg.total.grade} /> {t('qcs.replaces.b')}
          </p>
        )}
        {existing && (() => {
          const was = sampleTotal(existing);
          return (
            <p className="mt-2 inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-sky-50 text-sky-900 text-xs font-semibold">
              {t('qcs.regrade')} · {t('qcs.was')} <GradeTag grade={was.grade} pct={was.complete ? was.pct : undefined} />
              {existing.by ? <span className="font-normal">{t('qch.by', { who: existing.by })}</span> : null}
            </p>
          );
        })()}
        <div className="mt-2.5">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{t('qc.g.kebun')} · 15%</p>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
            {KEBUN.map((c) => (
              <span key={c.key} className="inline-flex items-center gap-1.5">
                {t(`qc.c.${c.key}`)} <ScoreChip v={kebun[c.key] ?? NaN} />
              </span>
            ))}
          </div>
        </div>
      </div>
      <fieldset className="px-4 py-2 bg-white mt-3 border-y border-slate-200">
        <legend className="sr-only">{t('qc.g.toko')}</legend>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500 pt-2">{t('qc.g.toko')} · 85%</p>
        <p className="text-xs text-slate-500 pb-1">{t('qcs.howTo')}</p>
        {MGMT.map((c) => (
          <ScoreSlider
            key={c.key}
            big
            c={c}
            v={qc[c.key]}
            set={(n) => {
              setQc((x) => (n === undefined ? Object.fromEntries(Object.entries(x).filter(([k]) => k !== c.key)) : { ...x, [c.key]: n }));
              setState('idle');
            }}
          />
        ))}
      </fieldset>
      {/* Ripeness when opened: not scored, it shows when in the season good fruit comes (the harvest window). */}
      <fieldset className="px-4 py-3 bg-white mt-3 border-y border-slate-200">
        <legend className="sr-only">{t('qcs.ripe')}</legend>
        <p className="text-sm font-semibold text-slate-800">{t('qcs.ripe')}</p>
        <p className="text-xs text-slate-500 mb-2">{t('qcs.ripe.hint')}</p>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('qcs.ripe')}>
          {(['kurang', 'pas', 'lewat'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={ripeness === r}
              onClick={() => {
                setRipeness(ripeness === r ? undefined : r);
                setState('idle');
              }}
              className={`min-h-11 rounded-xl border text-sm font-semibold transition-colors active:scale-95 ${ripeness === r ? (r === 'pas' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-amber-500 border-amber-500 text-white') : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}
            >
              {t(`qcs.ripe.${r}`)}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="px-4 py-3 bg-white mt-3 border-y border-slate-200 space-y-3">
        <QcPhotos photos={photos} setPhotos={setPhotos} uploading={uploading} setUploading={setUploading} tree={tree} name={sampleId(f)} />
        <label className="block space-y-1">
          <span className="text-sm font-semibold text-slate-800">{t('qc.note')}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} placeholder={t('qc.note.ph')} className={`${inputCls} !h-auto py-2`} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-semibold text-slate-800">{t('qcs.by')}</span>
          <input value={by} onChange={(e) => setBy(e.target.value)} maxLength={40} placeholder={t('qcs.by.ph')} className={inputCls} autoComplete="name" />
        </label>
      </div>
      <div className="sticky bottom-0 z-10 mt-3 px-4 py-3 border-t border-slate-200 bg-white/95 backdrop-blur flex items-center gap-2 flex-wrap pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <span className="text-sm text-slate-700 tabular mr-auto">
          {t('qc.total')} <strong className="text-lg text-slate-900">{total.pct.toLocaleString(locale, { maximumFractionDigits: 1 })}%</strong>
          {total.complete ? (
            <span className="ml-1.5 align-middle"><GradeTag grade={total.grade} /></span>
          ) : (
            <span className="text-xs text-slate-500"> · {t('qc.progress', { n: MGMT.filter((c) => qc[c.key] !== undefined).length, total: MGMT.length })}</span>
          )}
        </span>
        <SaveButton big state={state} onClick={save} disabled={!shopDone || uploading > 0 || !tree || state === 'saved'} label={existing ? t('qcs.saveAgain') : t('qcs.save')} />
        {!shopDone && <span className="w-full text-xs text-slate-500">{t('qcs.allSix')}</span>}
        {state === 'error' && <span role="alert" className="w-full text-xs text-rose-700">{t('fr.saveError')}</span>}
      </div>
    </div>
  );
};
