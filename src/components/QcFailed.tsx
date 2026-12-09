import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronRight, Search, Trash2 } from 'lucide-react';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { navigate, qcFailReportUrl, qcFailUrl } from '../lib/router';
import { removeFruitFeedback, saveFruitFeedback } from '../lib/fieldData';
import type { FruitRow } from '../lib/fruits';
import { addDays, formatShortDate, todayStr } from '../lib/treatments';
import { FAIL_REASONS, type FailReason, type FruitFeedback } from '../shared/harvestWindow';
import type { ReportPhoto } from '../types';
import { GradeTag } from './HarvestBits';
import { Link } from './Link';
import { inputCls } from './PageHeader';
import { QcPhotos, SaveButton, type SaveState } from './QcBits';
import { useVarietyName } from './useFruits';
import { compareTreeIds } from '../shared/treeOrder';

/** How far back a fruit can be picked from. */
export const FAIL_DAYS = 21;
const shortCode = (code: string) => code.replace(/-\d{4}(\d{4})-/, '-$1-');
const keyOf = (f: FruitRow) => `${f.harvest.id}/${f.index}`;
const NAME_KEY = 'cilowong.qc.by';
const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
};
const FLASH = 'cilowong.qc.failSaved';

/**
 * Buah gagal (#/qc/gagal): a fruit opened in the store that turned out a reject. Find it from its label (tree, day,
 * weight: "A7, 25 Nov, 1.010 g" is one tap), or report a tree's fruit that isn't in the list; then why it failed
 * (several reasons), photos, a note, who. Each failure counts on its tree (KPI on the tree page and the grading board)
 * and in its variety's harvest window (shared/harvestWindow).
 */
export const FailList: React.FC<{ fruits: FruitRow[] }> = ({ fruits }) => {
  const { t, locale } = useT();
  const { fruitFeedback, allTrees } = useFarm();
  const variety = useVarietyName();
  const [q, setQ] = useState('');
  const [flash] = useState(() => {
    try {
      const v = sessionStorage.getItem(FLASH);
      sessionStorage.removeItem(FLASH);
      return v;
    } catch {
      return null;
    }
  });
  const failed = useMemo(() => new Map(fruitFeedback.filter((x) => x.fruitKey).map((x) => [x.fruitKey!, x])), [fruitFeedback]);
  const from = addDays(todayStr(), -FAIL_DAYS);
  const search = q.trim().toUpperCase().replace(/\s+/g, '');
  const list = fruits
    .filter((f) => f.date >= from && f.treeId && (!search || String(f.treeId).toUpperCase().startsWith(search) || (f.code || '').toUpperCase().includes(search)))
    // Trees in order (as on the labels' tree IDs); a tree's fruits newest first.
    .sort((a, b) => compareTreeIds(a.treeId, b.treeId) || b.date.localeCompare(a.date));
  const shown = search ? list : list.slice(0, 40);
  const tree = allTrees.find((x) => x.id.toUpperCase() === search);
  const reported = [...fruitFeedback].sort((a, b) => (b.at || b.openedDate).localeCompare(a.at || a.openedDate)).slice(0, 30);
  const day = (d: string) => (d === todayStr() ? t('fr.today') : d === addDays(todayStr(), -1) ? t('fr.yesterday') : formatShortDate(d));
  const remove = async (x: FruitFeedback) => {
    if (!window.confirm(t('qcf.remove.confirm', { tree: x.treeId }))) return;
    await removeFruitFeedback(x.id).catch((e) => console.error('Failed-fruit delete failed:', e));
  };
  return (
    <div className="px-4 pt-4 space-y-5">
      {flash && (
        <p role="status" className="animate-pop flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-900">
          <Check className="w-4 h-4" />
          {flash}
        </p>
      )}
      <p className="text-sm text-slate-600">{t('qcf.intro', { days: FAIL_DAYS })}</p>
      <label className="relative block">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('qcf.search')}
          aria-label={t('qcf.search')}
          className={`${inputCls} pl-9 !h-12 text-base uppercase placeholder:normal-case`}
          autoCapitalize="characters"
        />
      </label>
      {tree && (
        <Link to={qcFailUrl(`tree:${tree.id}`)} className="flex items-center gap-2 px-3.5 py-3 rounded-xl border border-dashed border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50">
          {t('qcf.unknownFruit', { tree: tree.id })}
          <ChevronRight className="w-4 h-4 ml-auto text-slate-400" />
        </Link>
      )}
      <section>
        <h2 className="text-sm font-bold text-slate-800">
          {t('qcf.pick')} <span className="font-normal text-slate-500">· {list.length}</span>
        </h2>
        {shown.length ? (
          <ul className="mt-2 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
            {shown.map((f) => {
              const fb = failed.get(keyOf(f));
              return (
                <li key={f.key}>
                  <Link to={qcFailUrl(f.key)} className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50 active:bg-slate-100">
                    <span className="w-14 shrink-0 font-mono text-lg font-bold text-slate-900">{f.treeId}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-slate-800 truncate">{variety(f.variant) || '—'}</span>
                      <span className="block text-xs text-slate-500 tabular">
                        {day(f.date)} · <strong className="text-slate-700">{Math.round(f.weightG).toLocaleString(locale)} g</strong> · {f.code ? shortCode(f.code) : ''}
                      </span>
                    </span>
                    {fb ? <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-xs font-bold">{t('qcf.failed')}</span> : f.tg ? <GradeTag grade={f.tg.total.grade} /> : null}
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 p-4 bg-white rounded-xl border border-slate-200 text-sm text-slate-500 text-center">{t('qcf.none')}</p>
        )}
      </section>
      {reported.length > 0 && (
        <section>
          <h2 className="text-sm font-bold text-slate-800">
            {t('qcf.reported')} <span className="font-normal text-slate-500">· {fruitFeedback.length}</span>
          </h2>
          <ul className="mt-2 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {reported.map((x) => (
              <li key={x.id} className="flex items-start gap-3 px-3.5 py-3 hover:bg-slate-50">
                <Link to={qcFailReportUrl(x.id)} className="flex items-start gap-3 min-w-0 flex-1">
                {x.photos?.[0] ? <img src={x.photos[0].thumb || x.photos[0].url} alt="" className="w-11 h-11 rounded-md object-cover border border-slate-200 shrink-0" /> : <span className="w-11 h-11 shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-sm">
                    <strong className="font-mono">{x.treeId}</strong>
                    <span className="text-slate-500"> · {t('qcf.opened')} {formatShortDate(x.openedDate)}{x.pickDate ? ` · ${t('qcf.picked')} ${formatShortDate(x.pickDate)}` : ''}{x.weightG ? ` · ${x.weightG.toLocaleString(locale)} g` : ''}</span>
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {x.reasons.map((r) => (
                      <span key={r} className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-800 text-[11px] font-semibold">{t(`qcf.r.${r}`)}</span>
                    ))}
                  </span>
                  {x.note && <span className="block mt-1 text-xs text-slate-600">{x.note}</span>}
                </span>
                <ChevronRight className="w-4 h-4 mt-1 text-slate-400 shrink-0" aria-hidden />
                </Link>
                <button type="button" onClick={() => remove(x)} aria-label={t('qcf.remove', { tree: x.treeId })} className="p-2 -m-1 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50">
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

/** One failed fruit: what's known of it, why it failed, when it was opened, photos, note, who; save. */
export const FailForm: React.FC<{ fruit?: FruitRow; treeId: string }> = ({ fruit, treeId }) => {
  const { t, locale } = useT();
  const variety = useVarietyName();
  const { allTrees, fruitFeedback } = useFarm();
  const tree = treeId.toUpperCase();
  const variant = fruit?.variant || allTrees.find((x) => x.id === tree)?.variant;
  const already = fruit ? fruitFeedback.find((x) => x.fruitKey === keyOf(fruit)) : undefined;
  const [reasons, setReasons] = useState<FailReason[]>([]);
  const [opened, setOpened] = useState(todayStr());
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const [uploading, setUploading] = useState(0);
  const [by, setBy] = useState(readName());
  const [state, setState] = useState<SaveState>('idle');
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const toggle = (r: FailReason) => {
    setReasons((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]));
    setState('idle');
  };
  const save = async () => {
    setState('saving');
    try {
      const name = by.trim().slice(0, 40);
      try {
        if (name) localStorage.setItem(NAME_KEY, name);
      } catch {
        /* asked again next time */
      }
      await saveFruitFeedback({
        treeId: tree,
        fruitKey: fruit ? keyOf(fruit) : undefined,
        fruitCode: fruit?.code,
        pickDate: fruit?.date,
        openedDate: opened,
        reasons,
        note: note.trim().slice(0, 300) || undefined,
        photos: photos.length ? photos : undefined,
        weightG: fruit ? Math.round(fruit.weightG) : undefined,
        variety: variant,
        by: name || undefined,
      });
      try {
        sessionStorage.setItem(FLASH, t('qcf.saved', { tree }));
      } catch {
        /* no message */
      }
      setState('saved');
      setTimeout(() => navigate(qcFailUrl(), { replace: true }), 1100);
    } catch (e) {
      console.error('Failed-fruit save failed:', e);
      setState('error');
    }
  };
  return (
    <div>
      <div className="px-4 pt-4 pb-3 bg-white border-b border-slate-200">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-2xl font-bold text-slate-900">{tree}</span>
          <span className="text-base font-semibold text-slate-700">{variety(variant)}</span>
          {fruit?.tg && <span className="ml-auto"><GradeTag grade={fruit.tg.total.grade} /></span>}
        </div>
        <p className="text-sm text-slate-500 tabular">
          {fruit ? `${t('qcf.picked')} ${formatShortDate(fruit.date)} · ${Math.round(fruit.weightG).toLocaleString(locale)} g${fruit.code ? ` · ${shortCode(fruit.code)}` : ''}` : t('qcf.fruitUnknown')}
        </p>
        {already && <p className="mt-2 text-xs font-semibold text-rose-700">{t('qcf.already', { d: formatShortDate(already.openedDate) })}</p>}
      </div>
      <fieldset className="px-4 py-3 bg-white mt-3 border-y border-slate-200">
        <legend className="sr-only">{t('qcf.why')}</legend>
        <p className="text-sm font-bold text-slate-900">{t('qcf.why')}</p>
        <p className="text-xs text-slate-500 mb-2">{t('qcf.why.hint')}</p>
        <div className="flex flex-wrap gap-2">
          {FAIL_REASONS.map((r) => {
            const on = reasons.includes(r);
            return (
              <button
                key={r}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(r)}
                className={`min-h-11 px-3.5 rounded-xl border text-sm font-semibold transition-colors active:scale-95 ${on ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}
              >
                {on && <Check className="inline w-4 h-4 -mt-0.5 mr-1" />}
                {t(`qcf.r.${r}`)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="px-4 py-3 bg-white mt-3 border-y border-slate-200 space-y-3">
        <label className="block space-y-1">
          <span className="block text-sm font-semibold text-slate-800">{t('qcf.openedOn')}</span>
          <input type="date" value={opened} max={todayStr()} min={fruit?.date} onChange={(e) => setOpened(e.target.value || todayStr())} className={`${inputCls} !w-48`} />
        </label>
        <QcPhotos photos={photos} setPhotos={setPhotos} uploading={uploading} setUploading={setUploading} tree={tree} name={`gagal-${fruit ? fruit.harvest.id + '-' + fruit.index : tree}`} />
        <label className="block space-y-1">
          <span className="text-sm font-semibold text-slate-800">{t('qc.note')}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} placeholder={t('qcf.note.ph')} className={`${inputCls} !h-auto py-2`} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-semibold text-slate-800">{t('qcf.by')}</span>
          <input value={by} onChange={(e) => setBy(e.target.value)} maxLength={40} placeholder={t('qcs.by.ph')} className={inputCls} autoComplete="name" />
        </label>
      </div>
      <div className="sticky bottom-0 z-10 mt-3 px-4 py-3 border-t border-slate-200 bg-white/95 backdrop-blur flex items-center gap-2 flex-wrap pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <span className="text-sm text-slate-700 mr-auto">{reasons.length ? t('qcf.nReasons', { n: reasons.length }) : t('qcf.pickReason')}</span>
        <SaveButton big state={state} onClick={save} disabled={!reasons.length || uploading > 0 || state === 'saved'} label={t('qcf.save')} />
        {state === 'error' && <span role="alert" className="w-full text-xs text-rose-700">{t('fr.saveError')}</span>}
      </div>
    </div>
  );
};
