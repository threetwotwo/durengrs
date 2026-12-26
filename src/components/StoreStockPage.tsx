import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, Minus, Plus, Trash2 } from 'lucide-react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, where, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { addDays, formatShortDate, todayStr } from '../lib/treatments';
import { STORE_FLOWS, STORE_ITEMS, STORE_KINDS, STORE_TARGET, type StoreCat, type StoreKind, type StoreLoc, type StoreMove, storeBoard, storeKey } from '../shared/storeStock';
import { type SaveState, SaveButton } from './QcBits';
import { type ImportMove, movesFromStockSheet } from '../lib/storeImport';
import { useQueryParams } from '../lib/router';
import { DeliveriesView } from './StoreDeliveries';

/** The store's moves of the last 120 days (counts reset the balance, so older history isn't needed). */
export function useStoreMoves() {
  const [moves, setMoves] = useState<StoreMove[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'storeMoves'), where('date', '>=', addDays(todayStr(), -120))),
        (s) => setMoves(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as StoreMove)),
        (e) => {
          console.error('Store moves:', e);
          setError(e.message);
        }
      ),
    []
  );
  return { moves, error };
}

const tab = (on: boolean) =>
  `min-h-10 px-3.5 rounded-lg text-sm font-semibold ${on ? 'bg-slate-900 text-white' : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'}`;

/**
 * Stok toko (#/stock/toko; the shop's own copy at #/qc/stok): the shop's whiteboard as a page. The day's board per
 * item (AWAL, masuk, kendor, laku, promo, K/P, reject, AKHIR, against the daily target), for the shop or Rumah Puri,
 * fresh fruit, frozen packs or desserts; a form to record what happened (the same as a TOKO message on WhatsApp);
 * the day's records (a wrong one is deleted); and the last 14 days' sales.
 */
export const StoreStockPage: React.FC<{ shop?: boolean }> = ({ shop }) => {
  const { t, locale } = useT();
  const { workerLabel } = useFarm();
  const { moves, error } = useStoreMoves();
  const [params, setParams] = useQueryParams();
  const view = params.get('v') === 'kiriman' || params.get('kiriman') || params.get('baru') ? 'kiriman' : 'papan';
  const today = todayStr();
  const [date, setDate] = useState(today);
  const [cat, setCat] = useState<StoreCat>('fresh');
  const [loc, setLoc] = useState<StoreLoc>('toko');
  const board = useMemo(() => storeBoard(moves || [], date), [moves, date]);
  const items = STORE_ITEMS[cat];
  const rows = items.map((i) => board.get(storeKey(loc, cat, i)));
  const dayMoves = useMemo(() => (moves || []).filter((m) => m.date === date).sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))), [moves, date]);
  const num = (n: number) => n.toLocaleString(locale);
  const unit = cat === 'fresh' ? t('ss2.butir') : t('ss2.pack');

  // The last 14 days' sales of this category at the shop, per item.
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const sales = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of moves || []) if (x.kind === 'laku' && x.cat === cat && x.loc === 'toko' && x.date >= days[0]) m.set(`${x.item}/${x.date}`, (m.get(`${x.item}/${x.date}`) || 0) + x.qty);
    return m;
  }, [moves, cat, days[0]]);

  return (
    <div className={`space-y-4 ${shop ? 'px-4 pt-4 pb-10' : ''}`}>
      {!shop && (
        <div>
          <h1 className="text-xl font-bold text-slate-900">{t('ss2.title')}</h1>
          <p className="mt-1 text-sm text-slate-600">{t('ss2.desc')}</p>
        </div>
      )}
      {error && <p className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-900">{error}</p>}

      <div role="tablist" aria-label={t('ss2.title')} className="flex gap-1 p-1 rounded-lg bg-slate-200/70">
        {(['papan', 'kiriman'] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            onClick={() => setParams({ v: v === 'kiriman' ? 'kiriman' : null, kiriman: null, baru: null, dari: null })}
            className={`flex-1 min-h-10 rounded-md text-sm font-semibold ${view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            {t(`ss2.view.${v}`)}
          </button>
        ))}
      </div>

      {view === 'kiriman' ? (
        <DeliveriesView shop={shop} moves={moves || []} />
      ) : (
        <>

      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
          <button type="button" aria-label={t('ss2.prevDay')} onClick={() => setDate(addDays(date, -1))} className="min-h-10 px-2.5 text-slate-600 hover:bg-slate-50 rounded-l-lg">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label={t('ss2.date')} className="min-h-10 px-2 text-sm font-semibold text-slate-900 bg-transparent tabular" />
          <button type="button" aria-label={t('ss2.nextDay')} disabled={date >= today} onClick={() => setDate(addDays(date, 1))} className="min-h-10 px-2.5 text-slate-600 hover:bg-slate-50 rounded-r-lg disabled:opacity-30">
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
        {date !== today && (
          <button type="button" onClick={() => setDate(today)} className="text-sm font-semibold text-emerald-800 hover:underline min-h-10">
            {t('ss2.today')}
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <div role="group" aria-label={t('ss2.cat')} className="flex gap-1.5">
          {(['fresh', 'frozen', 'dessert'] as StoreCat[]).map((c) => (
            <button key={c} type="button" aria-pressed={cat === c} onClick={() => setCat(c)} className={tab(cat === c)}>
              {t(`ss2.cat.${c}`)}
            </button>
          ))}
        </div>
        <div role="group" aria-label={t('ss2.loc')} className="flex gap-1.5 sm:ml-auto">
          {(['toko', 'puri'] as StoreLoc[]).map((l) => (
            <button key={l} type="button" aria-pressed={loc === l} onClick={() => setLoc(l)} className={tab(loc === l)}>
              {t(`ss2.loc.${l}`)}
            </button>
          ))}
        </div>
      </div>

      {/* The board */}
      <section aria-labelledby="ss2-board" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <h2 id="ss2-board" className="sr-only">
          {t('ss2.board')}
        </h2>
        {moves === null ? (
          <p className="p-6 text-sm text-slate-500 text-center">{t('ss2.loading')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular">
              <thead>
                <tr className="bg-slate-900 text-white text-[11px] uppercase tracking-wide">
                  <th scope="col" className="text-left font-semibold px-3 py-2.5 sticky left-0 bg-slate-900">{t('ss2.col.item')}</th>
                  <th scope="col" className="text-right font-semibold px-2.5 py-2.5">{t('ss2.col.awal')}</th>
                  {STORE_FLOWS.map((k) => (
                    <th key={k} scope="col" className="text-right font-semibold px-2.5 py-2.5">{t(`ss2.k.${k}`)}</th>
                  ))}
                  {loc === 'puri' && <th scope="col" className="text-right font-semibold px-2.5 py-2.5">{t('ss2.k.pindah')}</th>}
                  <th scope="col" className="text-right font-semibold px-3 py-2.5 sticky right-0 bg-slate-900 shadow-[-8px_0_8px_-8px_rgba(0,0,0,0.3)]">{t('ss2.col.akhir')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, i) => {
                  const r = rows[i];
                  const target = loc === 'toko' && cat === 'fresh' ? STORE_TARGET[item] : undefined;
                  const akhir = r?.akhir ?? 0;
                  const short = target !== undefined && akhir < target;
                  const cell = (n: number | undefined, tone = 'text-slate-700') => <td className={`text-right px-2.5 py-2.5 ${n ? tone : 'text-slate-300'}`}>{n ? num(n) : '·'}</td>;
                  return (
                    <tr key={item} className={r ? '' : 'text-slate-400'}>
                      <th scope="row" className="text-left font-bold text-slate-900 px-3 py-2.5 sticky left-0 bg-white">{item}</th>
                      {cell(r?.awal, 'text-slate-900')}
                      {STORE_FLOWS.map((k) => (
                        <React.Fragment key={k}>{cell(r?.flows[k], k === 'masuk' || k === 'kendor' ? 'text-emerald-700' : k === 'reject' ? 'text-rose-700' : 'text-slate-700')}</React.Fragment>
                      ))}
                      {loc === 'puri' && cell(r?.flows.pindah)}
                      <td className="text-right px-3 py-2 sticky right-0 bg-white shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.15)]">
                        <span className={`inline-block min-w-9 px-2 py-0.5 rounded-md font-bold ${short ? 'bg-amber-100 text-amber-900' : akhir ? 'bg-emerald-50 text-emerald-900' : 'text-slate-400'}`}>{num(akhir)}</span>
                        {target !== undefined && <span className="block text-[10px] text-slate-500">{t('ss2.target', { n: target })}</span>}
                        {r?.diff ? <span className={`block text-[10px] font-semibold ${r.diff < 0 ? 'text-rose-700' : 'text-sky-700'}`}>{t('ss2.diff', { n: `${r.diff > 0 ? '+' : ''}${r.diff}` })}</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="px-3 py-2 border-t border-slate-100 text-[11px] text-slate-500">{t('ss2.boardNote', { unit })}</p>
      </section>

      <EntryForm date={date} cat={cat} loc={loc} shop={shop} />

      {/* The day's records */}
      <section aria-labelledby="ss2-day">
        <h2 id="ss2-day" className="text-sm font-bold text-slate-900">
          {t('ss2.records', { d: date === today ? t('ss2.today') : formatShortDate(date) })} <span className="font-normal text-slate-500">· {dayMoves.length}</span>
        </h2>
        {dayMoves.length ? (
          <ul className="mt-2 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {dayMoves.map((m) => (
              <MoveRow key={m.id} m={m} who={m.workerPhone ? workerLabel(m.workerPhone) : m.by || (m.source === 'import' ? t('ss2.import') : '')} />
            ))}
          </ul>
        ) : (
          <p className="mt-2 p-4 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">{t('ss2.noRecords')}</p>
        )}
      </section>

      {/* Sales, last 14 days */}
      <section aria-labelledby="ss2-sales" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <h2 id="ss2-sales" className="px-4 pt-3 pb-2 text-sm font-bold text-slate-900">
          {t('ss2.sales', { cat: t(`ss2.cat.${cat}`) })}
        </h2>
        <div className="overflow-x-auto">
          <table className="text-xs tabular">
            <thead>
              <tr className="text-slate-500">
                <th scope="col" className="text-left font-semibold px-3 py-1.5 sticky left-0 bg-white">{t('ss2.col.item')}</th>
                {days.map((d) => (
                  <th key={d} scope="col" className={`font-semibold px-1.5 py-1.5 text-center ${d === date ? 'text-slate-900' : ''}`}>
                    {Number(d.slice(8))}
                  </th>
                ))}
                <th scope="col" className="font-semibold px-3 py-1.5 text-right">{t('ss2.avg')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const vals = days.map((d) => sales.get(`${item}/${d}`) || 0);
                const total = vals.reduce((a, b) => a + b, 0);
                return (
                  <tr key={item} className="border-t border-slate-100">
                    <th scope="row" className="text-left font-bold text-slate-900 px-3 py-1.5 sticky left-0 bg-white">{item}</th>
                    {vals.map((v, j) => (
                      <td key={days[j]} className={`px-1.5 py-1.5 text-center ${v ? 'text-slate-900' : 'text-slate-300'}`}>
                        {v || '·'}
                      </td>
                    ))}
                    <td className="px-3 py-1.5 text-right font-semibold text-slate-900">{total ? (total / 14).toLocaleString(locale, { maximumFractionDigits: 1 }) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {!shop && <SheetImport moves={moves || []} />}
        </>
      )}

      <section className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950">
        <p className="flex items-center gap-2 font-bold">
          <MessageCircle className="w-4 h-4" /> {t('ss2.wa')}
        </p>
        <p className="mt-1">{t('ss2.waHow')}</p>
        <ul className="mt-2 space-y-1 font-mono text-[13px]">
          <li>TOKO LAKU MK 3 BT 2</li>
          <li>TOKO MASUK MK 10 · KENDOR · PROMO · PRODUKSI · REJECT</li>
          <li>TOKO OPNAME MK 7 BT 5</li>
          <li>TOKO PINDAH BT 5 · TOKO PURI OPNAME MK 7</li>
          <li>TOKO FROZEN LAKU MK 2 · TOKO DESSERT LAKU MOCHI 4</li>
          <li>TOKO KIRIMAN Suhar · BW 3.2 3.5 2.8 (berat tiap buah)</li>
          <li>TOKO</li>
        </ul>
      </section>
    </div>
  );
};

const MoveRow: React.FC<{ m: StoreMove; who: string }> = ({ m, who }) => {
  const { t } = useT();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const time = m.at && /T\d\d:\d\d/.test(m.at) ? new Date(m.at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }) : '';
  return (
    <li className="flex items-center gap-3 px-3.5 py-2.5">
      <span className="w-11 text-xs text-slate-500 tabular">{time}</span>
      <span className="min-w-0 flex-1 text-sm">
        <strong className="text-slate-900">{t(`ss2.k.${m.kind}`)}</strong> {m.item}
        {m.cat !== 'fresh' && <span className="text-slate-500"> · {t(`ss2.cat.${m.cat}`)}</span>}
        {m.loc === 'puri' && m.kind !== 'pindah' && <span className="text-slate-500"> · {t('ss2.loc.puri')}</span>}{' '}
        <strong className="tabular">{m.qty}</strong>
        {(who || m.note) && <span className="block text-xs text-slate-500 truncate">{[who, m.note].filter(Boolean).join(' · ')}</span>}
      </span>
      {ask ? (
        <span className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await deleteDoc(doc(db, 'storeMoves', m.id));
              } catch (e) {
                console.error(e);
                setBusy(false);
              }
            }}
            className="min-h-9 px-3 rounded-lg bg-rose-600 text-white text-xs font-bold"
          >
            {t('ss2.delete')}
          </button>
          <button type="button" onClick={() => setAsk(false)} className="min-h-9 px-2 text-xs font-semibold text-slate-600">
            {t('ss2.cancel')}
          </button>
        </span>
      ) : (
        <button type="button" aria-label={t('ss2.delete')} onClick={() => setAsk(true)} className="min-h-9 min-w-9 grid place-items-center rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50">
          <Trash2 className="w-4 h-4" />
        </button>
      )}
    </li>
  );
};

/** Record what happened (the web twin of a TOKO message): what, then a count per item. */
const EntryForm: React.FC<{ date: string; cat: StoreCat; loc: StoreLoc; shop?: boolean }> = ({ date, cat, loc, shop }) => {
  const { t } = useT();
  const [kind, setKind] = useState<StoreKind>('laku');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [state, setState] = useState<SaveState>('idle');
  const kinds = STORE_KINDS.filter((k) => (k === 'pindah' ? cat === 'fresh' || loc === 'puri' : true));
  const filled = Object.entries(qty).filter(([, n]) => n > 0 || (kind === 'opname' && n === 0));
  useEffect(() => setQty({}), [cat, loc]);
  const save = async () => {
    if (!filled.length) return;
    setState('saving');
    try {
      const at = new Date().toISOString();
      await Promise.all(
        filled.map(([item, n], i) =>
          addDoc(collection(db, 'storeMoves'), {
            date,
            kind,
            cat,
            item,
            qty: n,
            loc: kind === 'pindah' ? 'puri' : loc,
            source: 'web',
            by: shop ? 'Toko (web)' : 'Admin (web)',
            at: `${at.slice(0, 19)}.${String(i).padStart(3, '0')}Z`,
          })
        )
      );
      setState('saved');
      setQty({});
      setTimeout(() => setState('idle'), 1500);
    } catch (e) {
      console.error(e);
      setState('error');
    }
  };
  return (
    <section aria-labelledby="ss2-form" className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <h2 id="ss2-form" className="text-sm font-bold text-slate-900">
        {t('ss2.record', { where: t(`ss2.loc.${loc}`), cat: t(`ss2.cat.${cat}`) })}
      </h2>
      <div role="group" aria-label={t('ss2.what')} className="flex flex-wrap gap-1.5">
        {kinds.map((k) => (
          <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={`min-h-9 px-3 rounded-full border text-sm font-semibold ${kind === k ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`}>
            {t(`ss2.k.${k}`)}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{t(`ss2.help.${kind}`)}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {STORE_ITEMS[cat].map((item) => {
          const n = qty[item];
          const set = (v: number | undefined) => setQty((q) => ({ ...q, [item]: v === undefined || Number.isNaN(v) ? (undefined as any) : Math.max(0, v) }));
          return (
            <div key={item} className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 ${n ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200'}`}>
              <span className="w-10 shrink-0 font-bold text-slate-900 text-sm">{item}</span>
              <button type="button" aria-label={t('ss2.less', { item })} onClick={() => set((n || 0) - 1)} className="min-h-9 min-w-9 grid place-items-center rounded-md text-slate-500 hover:bg-slate-100">
                <Minus className="w-4 h-4" />
              </button>
              <input
                inputMode="numeric"
                aria-label={item}
                value={n ?? ''}
                onChange={(e) => set(e.target.value === '' ? undefined : Number(e.target.value))}
                className="w-9 min-w-0 flex-1 min-h-9 text-center text-base font-bold tabular bg-transparent rounded-md focus:outline-2 focus:outline-emerald-600"
              />
              <button type="button" aria-label={t('ss2.more', { item })} onClick={() => set((n || 0) + 1)} className="min-h-9 min-w-9 grid place-items-center rounded-md text-slate-500 hover:bg-slate-100">
                <Plus className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500">{filled.length ? filled.map(([i, n]) => `${i} ${n}`).join(' · ') : t('ss2.pick')}</span>
        <SaveButton state={state} onClick={save} disabled={!filled.length} label={t('ss2.save')} />
      </div>
    </section>
  );
};

/** SheetJS, loaded only when the owner imports a sheet (it reads the file in the browser). */
const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';

/**
 * The owner's one-off: pick the Inventory Plan .xlsx, read its Stock Monitoring tab here in the browser, see what it
 * holds, and save it as the stock's history. Saving again replaces the earlier import; WhatsApp and web records stay.
 */
const SheetImport: React.FC<{ moves: StoreMove[] }> = ({ moves }) => {
  const { t } = useT();
  const [found, setFound] = useState<ImportMove[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>('idle');
  const earlier = moves.filter((m) => m.source === 'import');
  const read = async (file: File) => {
    setErr(null);
    setFound(null);
    try {
      const XLSX: any = await import(/* @vite-ignore */ SHEETJS);
      const wb = XLSX.read(await file.arrayBuffer());
      const ws = wb.Sheets['Stock Monitoring'];
      if (!ws) throw new Error(t('ss2.imp.noTab'));
      const m = movesFromStockSheet((a) => ws[a]?.v, todayStr());
      if (!m.length) throw new Error(t('ss2.imp.empty'));
      setFound(m);
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
  };
  const save = async () => {
    if (!found) return;
    setState('saving');
    try {
      const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [
        ...earlier.map((m) => (b: ReturnType<typeof writeBatch>) => b.delete(doc(db, 'storeMoves', m.id))),
        ...found.map((m) => (b: ReturnType<typeof writeBatch>) => b.set(doc(collection(db, 'storeMoves')), m)),
      ];
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(db);
        ops.slice(i, i + 400).forEach((f) => f(b));
        await b.commit();
      }
      setState('saved');
      setFound(null);
    } catch (e: any) {
      console.error(e);
      setErr(e?.message || String(e));
      setState('error');
    }
  };
  return (
    <details className="bg-white rounded-xl border border-slate-200 p-4 group">
      <summary className="cursor-pointer text-sm font-bold text-slate-900 list-none flex items-center justify-between">
        {t('ss2.imp.title')}
        <span className="text-xs font-normal text-slate-500">{earlier.length ? t('ss2.imp.done', { n: earlier.length }) : t('ss2.imp.none')}</span>
      </summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-slate-600">{t('ss2.imp.how')}</p>
        <input type="file" accept=".xlsx" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} className="block text-sm" />
        {err && <p className="p-2 rounded-lg bg-rose-50 text-rose-900">{err}</p>}
        {found && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <p>{t('ss2.imp.found', { n: found.length, from: formatShortDate(found[0].date), to: formatShortDate(found[found.length - 1].date) })}</p>
            {earlier.length > 0 && <p className="text-amber-800">{t('ss2.imp.replace', { n: earlier.length })}</p>}
          </div>
        )}
        {(found || state !== 'idle') && <SaveButton state={state} onClick={save} disabled={!found} label={t('ss2.imp.save')} />}
      </div>
    </details>
  );
};
