import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Plus, Sprout, Trash2, Truck, X } from 'lucide-react';
import { addDoc, arrayUnion, collection, doc, onSnapshot, query, updateDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useFarm } from '../context/FarmContext';
import { useT } from '../i18n';
import { saveFruitFeedback } from '../lib/fieldData';
import { useQueryParams } from '../lib/router';
import { addDays, formatShortDate, todayStr } from '../lib/treatments';
import { FAIL_REASONS, type FailReason } from '../shared/harvestWindow';
import { DELIVERY_ITEMS, type DeliveryLine, type DeliveryReject, FARM_NAME, type StoreDelivery, deliveryTotals, farmItem, lineFromWeights, supplierName, supplierSummary } from '../shared/storeDeliveries';
import type { StoreMove } from '../shared/storeStock';
import { type SaveState, SaveButton } from './QcBits';
import { useFruits } from './useFruits';
import { inputCls } from './PageHeader';
import { type FarmFruit, type FarmMatch, type ImportDelivery, deliveriesFromPoSheet, matchFarmFruit } from '../lib/poImport';

/** The deliveries of the last 120 days. */
export function useDeliveries() {
  const [list, setList] = useState<StoreDelivery[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'storeDeliveries'), where('date', '>=', addDays(todayStr(), -120))),
        (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as any) }) as StoreDelivery).sort((a, b) => b.date.localeCompare(a.date) || String(b.at || '').localeCompare(String(a.at || '')))),
        (e) => console.error('Deliveries:', e)
      ),
    []
  );
  return list;
}

const kg = (n: number, locale: string) => `${n.toLocaleString(locale, { maximumFractionDigits: 2 })} kg`;
const pct = (r?: number) => (r === undefined ? '—' : `${Math.round(r * 100)}%`);
const chip = (on: boolean) => `min-h-9 px-3 rounded-full border text-sm font-semibold ${on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'}`;

/**
 * Kiriman (Stok toko › Kiriman): what came into the shop and from where. Per supplier (our farm too): deliveries,
 * fruit, kg, rejects and claims still open; the deliveries, each opening its fruit; and two ways in: from our farm
 * (the Laporan PANEN fruit, ticked) and from a supplier (each fruit's weight). A fruit that turns out bad is marked on
 * its delivery: ours goes to Buah gagal (its tree's quality), a supplier's stays on the delivery, to claim.
 */
export const DeliveriesView: React.FC<{ shop?: boolean; moves: StoreMove[] }> = ({ shop, moves }) => {
  const { t, locale } = useT();
  const [params, setParams] = useQueryParams();
  const list = useDeliveries();
  const { fruitFeedback } = useFarm();
  const failed = useMemo(() => new Set(fruitFeedback.map((x) => x.fruitKey).filter(Boolean) as string[]), [fruitFeedback]);
  const open = params.get('kiriman');
  const adding = params.get('baru');
  const who = params.get('dari');
  if (adding === 'kebun') return <FarmDeliveryForm deliveries={list || []} onDone={() => setParams({ baru: null })} />;
  if (adding === 'pemasok') return <SupplierDeliveryForm deliveries={list || []} onDone={() => setParams({ baru: null })} />;
  if (open) {
    const d = list?.find((x) => x.id === open);
    if (list && !d) return <p className="p-6 bg-white rounded-xl border border-slate-200 text-sm text-slate-600 text-center">{t('sd.notFound')}</p>;
    return d ? <DeliveryDetail d={d} shop={shop} failed={failed} moves={moves} onBack={() => setParams({ kiriman: null })} /> : null;
  }
  const rows = supplierSummary(list || [], failed);
  const shown = (list || []).filter((d) => !who || (d.from === 'kebun' ? FARM_NAME : supplierName(d.supplier)) === who);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setParams({ baru: 'kebun' })} className="min-h-12 px-3 rounded-xl bg-emerald-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-emerald-700">
          <Sprout className="w-4 h-4" /> {t('sd.newFarm')}
        </button>
        <button type="button" onClick={() => setParams({ baru: 'pemasok' })} className="min-h-12 px-3 rounded-xl bg-slate-900 text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-800">
          <Truck className="w-4 h-4" /> {t('sd.newSupplier')}
        </button>
      </div>

      <section aria-labelledby="sd-sup" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <h2 id="sd-sup" className="px-4 pt-3 pb-2 text-sm font-bold text-slate-900">{t('sd.bySupplier')}</h2>
        {list === null ? (
          <p className="px-4 pb-4 text-sm text-slate-500">{t('ss2.loading')}</p>
        ) : rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-slate-500 border-y border-slate-100">
                  <th scope="col" className="text-left font-semibold px-4 py-2">{t('sd.col.supplier')}</th>
                  <th scope="col" className="hidden sm:table-cell text-right font-semibold px-2 py-2">{t('sd.col.deliveries')}</th>
                  <th scope="col" className="text-right font-semibold px-2 py-2">{t('sd.col.fruit')}</th>
                  <th scope="col" className="text-right font-semibold px-2 py-2">{t('sd.col.rejects')}</th>
                  <th scope="col" className="hidden sm:table-cell text-right font-semibold px-4 py-2">{t('sd.col.claims')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.supplier} className={`cursor-pointer hover:bg-slate-50 ${who === r.supplier ? 'bg-slate-50' : ''}`} onClick={() => setParams({ dari: who === r.supplier ? null : r.supplier })}>
                    <th scope="row" className="text-left font-semibold text-slate-900 px-4 py-2.5">
                      <button type="button" className="text-left hover:underline" aria-pressed={who === r.supplier}>
                        {r.supplier}
                      </button>
                      <span className="block text-[11px] font-normal text-slate-500">
                        <span className="sm:hidden">{t('sd.deliveriesN', { n: r.deliveries })} · </span>
                        {t('sd.last', { d: formatShortDate(r.last) })}
                      </span>
                      {r.pending > 0 && <span className="sm:hidden inline-block mt-1 px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-bold">{t('sd.pendingN', { n: r.pending })}</span>}
                    </th>
                    <td className="hidden sm:table-cell text-right px-2 py-2.5 text-slate-700">{r.deliveries}</td>
                    <td className="text-right px-2 py-2.5 text-slate-700 whitespace-nowrap">
                      {r.count}
                      <span className="block text-[11px] text-slate-500">{kg(r.kg, locale)}</span>
                    </td>
                    <td className={`text-right px-2 sm:px-2 pr-4 py-2.5 font-semibold whitespace-nowrap ${r.rejected ? ((r.rate || 0) >= 0.2 ? 'text-rose-700' : 'text-amber-700') : 'text-slate-400'}`}>
                      {r.rejected ? `${r.rejected} · ${pct(r.rate)}` : '—'}
                      {r.rejected > 0 && <span className="block text-[11px] font-normal text-slate-500">{kg(r.rejectedKg, locale)}</span>}
                    </td>
                    <td className="hidden sm:table-cell text-right px-4 py-2.5">
                      {r.pending ? <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">{t('sd.pendingN', { n: r.pending })}</span> : <span className="text-slate-400">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-4 pb-4 text-sm text-slate-500">{t('sd.none')}</p>
        )}
        <p className="px-4 py-2 border-t border-slate-100 text-[11px] text-slate-500">{t('sd.summaryNote')}</p>
      </section>

      <section aria-labelledby="sd-list">
        <h2 id="sd-list" className="text-sm font-bold text-slate-900 flex items-center gap-2">
          {who ? t('sd.listFrom', { who }) : t('sd.list')} <span className="font-normal text-slate-500">· {shown.length}</span>
          {who && (
            <button type="button" onClick={() => setParams({ dari: null })} className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
              <X className="w-3.5 h-3.5" /> {t('sd.all')}
            </button>
          )}
        </h2>
        {shown.length > 0 && (
          <ul className="mt-2 bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {shown.slice(0, 80).map((d) => {
              const tt = deliveryTotals(d, failed);
              return (
                <li key={d.id}>
                  <button type="button" onClick={() => setParams({ kiriman: d.id })} className="w-full flex items-center gap-3 px-3.5 py-3 text-left hover:bg-slate-50">
                    <span className={`w-9 h-9 shrink-0 rounded-lg grid place-items-center ${d.from === 'kebun' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{d.from === 'kebun' ? <Sprout className="w-4 h-4" /> : <Truck className="w-4 h-4" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-2">
                        <strong className="text-slate-900 truncate">{d.from === 'kebun' ? FARM_NAME : supplierName(d.supplier)}</strong>
                        <span className="text-xs text-slate-500 tabular shrink-0">{formatShortDate(d.date)}</span>
                      </span>
                      <span className="block text-xs text-slate-600 tabular truncate">
                        {d.lines.map((l) => `${l.item}${l.grade ? ` ${l.grade}` : ''} ${l.count}`).join(' · ')} · {kg(tt.kg, locale)}
                      </span>
                    </span>
                    {tt.rejected > 0 && (
                      <span className={`shrink-0 px-1.5 py-0.5 rounded-md text-xs font-bold ${d.from === 'pemasok' && d.claim !== 'claimed' && d.claim !== 'none' ? 'bg-amber-100 text-amber-900' : 'bg-rose-50 text-rose-800'}`}>
                        {t('sd.rejectsN', { n: tt.rejected })}
                      </span>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!shop && <PoImport deliveries={list || []} />}
    </div>
  );
};

type Target = { line: number; i?: number };

/** One delivery: its fruit by variety; tap one to mark it a reject (ours to Buah gagal, a supplier's to claim). */
const DeliveryDetail: React.FC<{ d: StoreDelivery; shop?: boolean; failed: Set<string>; moves: StoreMove[]; onBack: () => void }> = ({ d, shop, failed, moves, onBack }) => {
  const { t, locale } = useT();
  const { fruitFeedback } = useFarm();
  const fruits = useFruits();
  const [target, setTarget] = useState<Target | null>(null);
  const [askDelete, setAskDelete] = useState(false);
  const tt = deliveryTotals(d, failed);
  const isFarm = d.from === 'kebun';
  const rejectAt = (line: number, i: number) => (d.rejects || []).findIndex((r) => r.line === line && r.i === i);
  const setClaim = (claim: StoreDelivery['claim']) => updateDoc(doc(db, 'storeDeliveries', d.id), { claim }).catch((e) => console.error(e));
  const undo = async (idx: number) => {
    const r = (d.rejects || [])[idx];
    const rejects = (d.rejects || []).filter((_, k) => k !== idx);
    const move = moves.find((m) => m.deliveryId === d.id && m.kind === 'reject' && m.item === d.lines[r.line]?.item);
    const b = writeBatch(db);
    b.update(doc(db, 'storeDeliveries', d.id), { rejects });
    if (move) b.delete(doc(db, 'storeMoves', move.id));
    await b.commit().catch((e) => console.error(e));
  };
  const remove = async () => {
    const b = writeBatch(db);
    b.delete(doc(db, 'storeDeliveries', d.id));
    for (const m of moves.filter((x) => x.deliveryId === d.id)) b.delete(doc(db, 'storeMoves', m.id));
    await b.commit().catch((e) => console.error(e));
    onBack();
  };

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 min-h-9">
        <ArrowLeft className="w-4 h-4" /> {t('sd.list')}
      </button>
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{isFarm ? t('sd.fromFarm') : t('sd.fromSupplier')}</p>
        <h2 className="text-xl font-bold text-slate-900">{isFarm ? FARM_NAME : d.supplier}</h2>
        <p className="text-sm text-slate-600 tabular">
          {formatShortDate(d.date)} · {t('sd.fruitN', { n: tt.count })} · {kg(tt.kg, locale)}
          {tt.rejected > 0 && <span className="text-rose-700 font-semibold"> · {t('sd.rejectsN', { n: tt.rejected })} ({kg(tt.rejectedKg, locale)})</span>}
        </p>
        {d.note && <p className="mt-1 text-sm text-slate-600">{d.note}</p>}
      </div>

      {!isFarm && tt.rejected > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-sm">
          <p className="font-semibold text-amber-950">{t('sd.claim')}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(['pending', 'claimed', 'none'] as const).map((c) => (
              <button key={c} type="button" aria-pressed={(d.claim || 'pending') === c} onClick={() => setClaim(c)} className={chip((d.claim || 'pending') === c)}>
                {t(`sd.claim.${c}`)}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="text-xs text-slate-500">{isFarm ? t('sd.tapFarm') : t('sd.tapSupplier')}</p>
      {d.lines.map((l, li) => (
        <section key={li} className="bg-white rounded-xl border border-slate-200 p-3.5">
          <h3 className="text-sm font-bold text-slate-900">
            {l.item}
            {l.grade && <span className="ml-1.5 px-1.5 py-0.5 rounded bg-slate-100 text-xs">{l.grade}</span>}
            <span className="ml-2 font-normal text-slate-500 tabular">
              {t('sd.fruitN', { n: l.count })} · {kg(l.totalKg, locale)}
            </span>
            {l.note && <span className="ml-2 font-normal text-slate-500">{l.note}</span>}
          </h3>
          {l.weightsKg?.length ? (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {l.weightsKg.map((w, i) => {
                const key = l.fruitKeys?.[i];
                const bad = key ? failed.has(key) : rejectAt(li, i) >= 0;
                const on = target?.line === li && target.i === i;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setTarget(on ? null : { line: li, i })}
                    aria-pressed={on}
                    className={`min-h-10 px-2.5 rounded-lg border text-sm tabular text-left ${bad ? 'bg-rose-50 border-rose-300 text-rose-900' : on ? 'bg-slate-900 border-slate-900 text-white' : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'}`}
                  >
                    <span className="font-semibold">{w.toLocaleString(locale, { maximumFractionDigits: 3 })}</span>
                    {l.trees?.[i] && <span className={`block text-[10px] font-mono ${on ? 'text-slate-300' : 'text-slate-500'}`}>{l.trees[i]}</span>}
                    {bad && <span className="block text-[10px] font-bold uppercase">{t('sd.rejected')}</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <button type="button" onClick={() => setTarget({ line: li })} className="mt-2 min-h-10 px-3 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> {t('sd.addReject')}
            </button>
          )}
          {target?.line === li && (
            <RejectPanel
              d={d}
              line={l}
              target={target}
              existing={
                target.i !== undefined && l.fruitKeys?.[target.i]
                  ? fruitFeedback.find((x) => x.fruitKey === l.fruitKeys![target.i!])
                  : undefined
              }
              supplierIdx={target.i !== undefined ? rejectAt(li, target.i) : -1}
              fruit={target.i !== undefined && l.fruitKeys?.[target.i] ? fruits.find((f) => `${f.harvest.id}/${f.index}` === l.fruitKeys![target.i!]) : undefined}
              onUndo={undo}
              onDone={() => setTarget(null)}
            />
          )}
          {(d.rejects || []).some((r) => r.line === li && r.i === undefined) && (
            <ul className="mt-2 space-y-1">
              {(d.rejects || []).map((r, k) =>
                r.line === li && r.i === undefined ? (
                  <li key={k} className="flex items-center gap-2 text-sm text-rose-900">
                    <span className="px-1.5 py-0.5 rounded bg-rose-50 font-semibold tabular">
                      {t('sd.rejectLine', { n: r.count || 1, kg: r.weightKg ? kg(r.weightKg, locale) : '—' })}
                    </span>
                    {r.reasons.map((x) => t(`qcf.r.${x}`)).join(', ')}
                    <button type="button" onClick={() => undo(k)} className="ml-auto text-xs font-semibold text-slate-500 hover:text-rose-700">
                      {t('sd.undo')}
                    </button>
                  </li>
                ) : null
              )}
            </ul>
          )}
        </section>
      ))}

      {!shop && (
        <div className="pt-2">
          {askDelete ? (
            <span className="inline-flex items-center gap-2">
              <button type="button" onClick={remove} className="min-h-10 px-3.5 rounded-lg bg-rose-600 text-white text-sm font-bold">
                {t('sd.deleteYes')}
              </button>
              <button type="button" onClick={() => setAskDelete(false)} className="min-h-10 px-3 text-sm font-semibold text-slate-600">
                {t('ss2.cancel')}
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setAskDelete(true)} className="min-h-10 px-3 rounded-lg text-sm font-semibold text-slate-500 hover:text-rose-700 inline-flex items-center gap-1.5">
              <Trash2 className="w-4 h-4" /> {t('sd.delete')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** Mark a fruit (or, for a count-only line, some fruit) a reject: why, and a note. */
const RejectPanel: React.FC<{
  d: StoreDelivery;
  line: DeliveryLine;
  target: Target;
  existing?: { id: string; reasons: string[] };
  supplierIdx: number;
  fruit?: ReturnType<typeof useFruits>[number];
  onUndo: (idx: number) => void;
  onDone: () => void;
}> = ({ d, line, target, existing, supplierIdx, fruit, onUndo, onDone }) => {
  const { t } = useT();
  const [reasons, setReasons] = useState<FailReason[]>([]);
  const [note, setNote] = useState('');
  const [weight, setWeight] = useState('');
  const [count, setCount] = useState('1');
  const [state, setState] = useState<SaveState>('idle');
  const isFarm = d.from === 'kebun';
  const key = target.i !== undefined ? line.fruitKeys?.[target.i] : undefined;
  const w = target.i !== undefined ? line.weightsKg?.[target.i] : undefined;
  if (existing || supplierIdx >= 0) {
    return (
      <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm flex items-center gap-2">
        <span className="text-rose-900">
          {t('sd.alreadyRejected')}
          {existing && existing.reasons.length > 0 && `: ${existing.reasons.map((x) => t(`qcf.r.${x}`)).join(', ')}`}
          {supplierIdx >= 0 && (d.rejects?.[supplierIdx].reasons.length || 0) > 0 && `: ${d.rejects![supplierIdx].reasons.map((x) => t(`qcf.r.${x}`)).join(', ')}`}
        </span>
        {supplierIdx >= 0 && (
          <button type="button" onClick={() => (onUndo(supplierIdx), onDone())} className="ml-auto text-xs font-semibold text-slate-600 hover:text-rose-700">
            {t('sd.undo')}
          </button>
        )}
        {existing && <span className="ml-auto text-xs text-slate-500">{t('sd.onBuahGagal')}</span>}
      </div>
    );
  }
  const save = async () => {
    setState('saving');
    try {
      const at = new Date().toISOString();
      const n = target.i !== undefined ? 1 : Math.max(1, Math.round(Number(count) || 1));
      if (isFarm && key) {
        // Our farm's fruit: Buah gagal (its tree's quality), the same record the shop's QC page writes.
        await saveFruitFeedback({
          treeId: String(fruit?.treeId || line.trees?.[target.i!] || '?'),
          fruitKey: key,
          fruitCode: fruit?.code || line.codes?.[target.i!],
          pickDate: fruit?.date,
          openedDate: todayStr(),
          reasons,
          note: note.trim().slice(0, 300) || undefined,
          weightG: w ? Math.round(w * 1000) : undefined,
          variety: fruit?.variant,
          by: 'Kiriman',
        } as any);
      } else {
        const r: DeliveryReject = {
          line: target.line,
          ...(target.i !== undefined ? { i: target.i, weightKg: w } : { count: n, ...(Number(weight) > 0 ? { weightKg: Number(String(weight).replace(',', '.')) } : {}) }),
          reasons,
          ...(note.trim() ? { note: note.trim().slice(0, 300) } : {}),
          at,
        };
        await updateDoc(doc(db, 'storeDeliveries', d.id), { rejects: arrayUnion(r), ...(d.claim === 'claimed' || d.claim === 'none' ? {} : { claim: 'pending' }) });
      }
      // Off the shop's stock.
      await addDoc(collection(db, 'storeMoves'), { date: todayStr(), kind: 'reject', cat: 'fresh', item: line.item, qty: n, loc: 'toko', source: 'web', deliveryId: d.id, note: `Kiriman ${isFarm ? FARM_NAME : supplierName(d.supplier)}`, by: 'Kiriman', at });
      setState('saved');
      setTimeout(onDone, 700);
    } catch (e) {
      console.error(e);
      setState('error');
    }
  };
  return (
    <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
      <p className="text-sm font-semibold text-slate-900">
        {t('sd.markReject')} {w !== undefined && <span className="tabular">· {w} kg</span>}
      </p>
      {target.i === undefined && (
        <div className="flex gap-2">
          <label className="text-xs text-slate-600">
            {t('sd.howMany')}
            <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} className={`${inputCls} mt-1 w-20`} />
          </label>
          <label className="text-xs text-slate-600">
            {t('sd.totalKg')}
            <input inputMode="decimal" value={weight} onChange={(e) => setWeight(e.target.value)} className={`${inputCls} mt-1 w-24`} />
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {FAIL_REASONS.map((r) => (
          <button key={r} type="button" aria-pressed={reasons.includes(r)} onClick={() => setReasons((x) => (x.includes(r) ? x.filter((y) => y !== r) : [...x, r]))} className={`min-h-9 px-2.5 rounded-lg border text-sm font-semibold ${reasons.includes(r) ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white border-slate-300 text-slate-700'}`}>
            {t(`qcf.r.${r}`)}
          </button>
        ))}
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('sd.note')} className={inputCls} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-slate-500">{isFarm ? t('sd.farmRejectNote') : t('sd.supplierRejectNote')}</span>
        <SaveButton state={state} onClick={save} disabled={!reasons.length} label={t('sd.saveReject')} />
      </div>
    </div>
  );
};

/** A delivery from our farm: the Laporan PANEN fruit not yet delivered (last 10 days), ticked; each keeps its tree. */
const FarmDeliveryForm: React.FC<{ deliveries: StoreDelivery[]; onDone: () => void }> = ({ deliveries, onDone }) => {
  const { t, locale } = useT();
  const fruits = useFruits();
  const [date, setDate] = useState(todayStr());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [state, setState] = useState<SaveState>('idle');
  const sent = useMemo(() => new Set(deliveries.flatMap((d) => d.lines.flatMap((l) => l.fruitKeys || []))), [deliveries]);
  const since = addDays(todayStr(), -10);
  const open = useMemo(
    () => fruits.filter((f) => f.date >= since && f.treeId && !sent.has(`${f.harvest.id}/${f.index}`)).sort((a, b) => b.date.localeCompare(a.date) || String(a.treeId).localeCompare(String(b.treeId), undefined, { numeric: true })),
    [fruits, sent, since]
  );
  const days = [...new Set(open.map((f) => f.date))];
  const keyOf = (f: (typeof open)[number]) => `${f.harvest.id}/${f.index}`;
  const toggle = (k: string) => setPicked((p) => {
    const n = new Set(p);
    if (n.has(k)) n.delete(k);
    else n.add(k);
    return n;
  });
  const chosen = open.filter((f) => picked.has(keyOf(f)));
  const save = async () => {
    if (!chosen.length) return;
    setState('saving');
    try {
      const by = new Map<string, typeof chosen>();
      for (const f of chosen) {
        const item = farmItem(f.variant);
        by.set(item, [...(by.get(item) || []), f]);
      }
      const lines: DeliveryLine[] = [...by.entries()].map(([item, fs]) => ({
        ...lineFromWeights(item, '', fs.map((f) => f.weightG / 1000)),
        fruitKeys: fs.map(keyOf),
        codes: fs.map((f) => f.code || ''),
        trees: fs.map((f) => String(f.treeId)),
      }));
      const at = new Date().toISOString();
      const ref = doc(collection(db, 'storeDeliveries'));
      const b = writeBatch(db);
      b.set(ref, { date, from: 'kebun', supplier: FARM_NAME, lines, rejects: [], source: 'web', by: 'web', at });
      lines.forEach((l, i) => b.set(doc(collection(db, 'storeMoves')), { date, kind: 'masuk', cat: 'fresh', item: l.item, qty: l.count, loc: 'toko', source: 'web', deliveryId: ref.id, note: `Kiriman ${FARM_NAME}`, by: 'Kiriman', at: `${at.slice(0, 19)}.${String(i).padStart(3, '0')}Z` }));
      await b.commit();
      setState('saved');
      setTimeout(onDone, 700);
    } catch (e) {
      console.error(e);
      setState('error');
    }
  };
  return (
    <div className="space-y-4">
      <button type="button" onClick={onDone} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 min-h-9">
        <ArrowLeft className="w-4 h-4" /> {t('sd.list')}
      </button>
      <div>
        <h2 className="text-lg font-bold text-slate-900">{t('sd.newFarm')}</h2>
        <p className="text-sm text-slate-600">{t('sd.farmHow')}</p>
      </div>
      <label className="block text-sm font-semibold text-slate-700">
        {t('sd.arrived')}
        <input type="date" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${inputCls} mt-1 max-w-48`} />
      </label>
      {days.length ? (
        days.map((day) => {
          const fs = open.filter((f) => f.date === day);
          const all = fs.every((f) => picked.has(keyOf(f)));
          return (
            <section key={day} className="bg-white rounded-xl border border-slate-200 p-3.5">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                {t('sd.pickedOn', { d: formatShortDate(day) })} <span className="font-normal text-slate-500">· {fs.length}</span>
                <button type="button" onClick={() => setPicked((p) => { const n = new Set(p); fs.forEach((f) => (all ? n.delete(keyOf(f)) : n.add(keyOf(f)))); return n; })} className="ml-auto text-xs font-semibold text-emerald-800 hover:underline min-h-8">
                  {all ? t('sd.untickAll') : t('sd.tickAll')}
                </button>
              </h3>
              <div className="mt-2 grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {fs.map((f) => {
                  const on = picked.has(keyOf(f));
                  return (
                    <button key={keyOf(f)} type="button" aria-pressed={on} onClick={() => toggle(keyOf(f))} className={`min-h-12 px-2 py-1 rounded-lg border text-left text-xs ${on ? 'bg-emerald-50 border-emerald-500' : 'bg-white border-slate-200'}`}>
                      <span className="block font-mono font-bold text-slate-900">{f.treeId}</span>
                      <span className="block text-slate-600 tabular">
                        {farmItem(f.variant)} · {(f.weightG / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} kg
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })
      ) : (
        <p className="p-4 bg-white rounded-xl border border-slate-200 text-sm text-slate-500">{t('sd.farmNone')}</p>
      )}
      <div className="sticky bottom-2 flex items-center justify-between gap-3 p-3 rounded-xl bg-white border border-slate-200 shadow-sm">
        <span className="text-sm text-slate-700 tabular">
          {t('sd.fruitN', { n: chosen.length })} · {kg(chosen.reduce((a, f) => a + f.weightG / 1000, 0), locale)}
        </span>
        <SaveButton state={state} onClick={save} disabled={!chosen.length} label={t('sd.saveDelivery')} />
      </div>
    </div>
  );
};

/** A delivery from a supplier: who, when, and per variety each fruit's weight (or a count and total). */
const SupplierDeliveryForm: React.FC<{ deliveries: StoreDelivery[]; onDone: () => void }> = ({ deliveries, onDone }) => {
  const { t } = useT();
  const [supplier, setSupplier] = useState('');
  const [date, setDate] = useState(todayStr());
  const [rows, setRows] = useState([{ item: 'MK', grade: '', weights: '', count: '', total: '' }]);
  const [note, setNote] = useState('');
  const [state, setState] = useState<SaveState>('idle');
  const known = useMemo(() => [...new Set(deliveries.filter((d) => d.from === 'pemasok').map((d) => d.supplier))].sort(), [deliveries]);
  const lines: DeliveryLine[] = rows
    .map((r) => {
      const ws = r.weights.replace(/,(?=\d)/g, '.').split(/[\s+;/]+/).map(Number).filter((n) => n > 0);
      if (ws.length) return lineFromWeights(r.item, r.grade, ws);
      const count = Math.round(Number(r.count) || 0);
      const total = Number(String(r.total).replace(',', '.')) || 0;
      return count ? { item: r.item, grade: r.grade, count, totalKg: total } : null;
    })
    .filter((l): l is DeliveryLine => !!l);
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const save = async () => {
    if (!supplier.trim() || !lines.length) return;
    setState('saving');
    try {
      const at = new Date().toISOString();
      const ref = doc(collection(db, 'storeDeliveries'));
      const b = writeBatch(db);
      b.set(ref, { date, from: 'pemasok', supplier: supplier.trim(), lines, rejects: [], ...(note.trim() ? { note: note.trim() } : {}), source: 'web', by: 'web', at });
      lines.forEach((l, i) => b.set(doc(collection(db, 'storeMoves')), { date, kind: 'masuk', cat: 'fresh', item: l.item, qty: l.count, loc: 'toko', source: 'web', deliveryId: ref.id, note: `Kiriman ${supplierName(supplier)}`, by: 'Kiriman', at: `${at.slice(0, 19)}.${String(i).padStart(3, '0')}Z` }));
      await b.commit();
      setState('saved');
      setTimeout(onDone, 700);
    } catch (e) {
      console.error(e);
      setState('error');
    }
  };
  return (
    <div className="space-y-4">
      <button type="button" onClick={onDone} className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 min-h-9">
        <ArrowLeft className="w-4 h-4" /> {t('sd.list')}
      </button>
      <h2 className="text-lg font-bold text-slate-900">{t('sd.newSupplier')}</h2>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block text-sm font-semibold text-slate-700">
          {t('sd.col.supplier')}
          <input list="sd-suppliers" value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="Suhar, Kemranjen" className={`${inputCls} mt-1`} />
          <datalist id="sd-suppliers">
            {known.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          {t('sd.arrived')}
          <input type="date" value={date} max={todayStr()} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${inputCls} mt-1`} />
        </label>
      </div>
      {rows.map((r, i) => (
        <section key={i} className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex flex-wrap gap-2 items-end">
            <label className="text-xs font-semibold text-slate-600">
              {t('ss2.col.item')}
              <select value={r.item} onChange={(e) => set(i, { item: e.target.value })} className={`${inputCls} mt-1 w-24`}>
                {DELIVERY_ITEMS.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              {t('sd.grade')}
              <select value={r.grade} onChange={(e) => set(i, { grade: e.target.value })} className={`${inputCls} mt-1 w-20`}>
                {['', 'AA', 'A+', 'A', 'B', 'C', 'U'].map((g) => (
                  <option key={g} value={g}>
                    {g || '—'}
                  </option>
                ))}
              </select>
            </label>
            {rows.length > 1 && (
              <button type="button" aria-label={t('ss2.delete')} onClick={() => setRows((rs) => rs.filter((_, k) => k !== i))} className="ml-auto min-h-10 min-w-10 grid place-items-center rounded-lg text-slate-400 hover:text-rose-700">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <label className="block text-xs font-semibold text-slate-600">
            {t('sd.weights')}
            <textarea value={r.weights} onChange={(e) => set(i, { weights: e.target.value })} rows={2} placeholder="3.2 3.5 2.8 4.1" inputMode="decimal" className={`${inputCls} mt-1 font-mono`} />
          </label>
          {!r.weights.trim() && (
            <div className="flex gap-2">
              <label className="text-xs text-slate-600">
                {t('sd.orCount')}
                <input inputMode="numeric" value={r.count} onChange={(e) => set(i, { count: e.target.value })} className={`${inputCls} mt-1 w-20`} />
              </label>
              <label className="text-xs text-slate-600">
                {t('sd.totalKg')}
                <input inputMode="decimal" value={r.total} onChange={(e) => set(i, { total: e.target.value })} className={`${inputCls} mt-1 w-24`} />
              </label>
            </div>
          )}
        </section>
      ))}
      <button type="button" onClick={() => setRows((rs) => [...rs, { item: 'BT', grade: '', weights: '', count: '', total: '' }])} className="min-h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-700 inline-flex items-center gap-1.5">
        <Plus className="w-4 h-4" /> {t('sd.addLine')}
      </button>
      <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('sd.note')} className={inputCls} />
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-slate-700 tabular">{lines.map((l) => `${l.item} ${l.count}`).join(' · ') || t('sd.noLines')}</span>
        <SaveButton state={state} onClick={save} disabled={!supplier.trim() || !lines.length} label={t('sd.saveDelivery')} />
      </div>
    </div>
  );
};

const SHEETJS = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/xlsx.mjs';

/**
 * The owner's one-off: the Inventory Plan's PO & AP tab, read here in the browser (no prices, payments or notes).
 * Our farm's fruit is matched back to its Laporan PANEN record by weight, shown before saving; a matched reject goes
 * to Buah gagal (its tree's quality). Saving again replaces the earlier import. No stock moves: the stock's history
 * comes from the Stock Monitoring tab.
 */
const PoImport: React.FC<{ deliveries: StoreDelivery[] }> = ({ deliveries }) => {
  const { t, locale } = useT();
  const fruits = useFruits();
  const { fruitFeedback } = useFarm();
  const [found, setFound] = useState<{ ds: ImportDelivery[]; matches: FarmMatch[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [state, setState] = useState<SaveState>('idle');
  const [showMatches, setShowMatches] = useState(false);
  const earlier = deliveries.filter((d) => d.source === 'import');
  const earlierFb = fruitFeedback.filter((f) => (f as any).source === 'import');
  const farm: FarmFruit[] = useMemo(
    () => fruits.filter((f) => f.treeId).map((f) => ({ key: `${f.harvest.id}/${f.index}`, treeId: String(f.treeId), code: f.code, date: f.date, weightG: f.weightG, item: farmItem(f.variant), variety: f.variant })),
    [fruits]
  );
  const read = async (file: File) => {
    setErr(null);
    setFound(null);
    try {
      const XLSX: any = await import(/* @vite-ignore */ SHEETJS);
      const wb = XLSX.read(await file.arrayBuffer(), { cellFormula: true });
      const ws = wb.Sheets['PO & AP'];
      if (!ws) throw new Error(t('sd.imp.noTab'));
      const ds = deliveriesFromPoSheet((a) => ws[a], todayStr());
      if (!ds.length) throw new Error(t('ss2.imp.empty'));
      setFound({ ds, matches: matchFarmFruit(ds, farm, addDays) });
    } catch (e: any) {
      setErr(e?.message || String(e));
    }
  };
  // Matched fruit that the sheet lists as rejects.
  const rejectMatches = found
    ? found.matches.filter((m) => found.ds[m.delivery].rejects.some((r) => r.line === m.line && r.i === m.i))
    : [];
  const farmRejects = found ? found.ds.filter((d) => d.from === 'kebun').reduce((a, d) => a + d.rejects.length, 0) : 0;
  const save = async () => {
    if (!found) return;
    setState('saving');
    try {
      const already = new Set(fruitFeedback.filter((f) => (f as any).source !== 'import').map((f) => f.fruitKey));
      const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
      for (const d of earlier) ops.push((b) => b.delete(doc(db, 'storeDeliveries', d.id)));
      for (const f of earlierFb) ops.push((b) => b.delete(doc(db, 'fruitFeedback', f.id)));
      const at = new Date().toISOString();
      found.ds.forEach((d, di) => {
        const ms = found.matches.filter((m) => m.delivery === di);
        const lines = d.lines.map((l, li) => {
          const mine = ms.filter((m) => m.line === li);
          if (!mine.length || !l.weightsKg) return l;
          const fruitKeys = l.weightsKg.map((_, i) => mine.find((m) => m.i === i)?.fruit.key || '');
          return { ...l, fruitKeys, codes: l.weightsKg.map((_, i) => mine.find((m) => m.i === i)?.fruit.code || ''), trees: l.weightsKg.map((_, i) => mine.find((m) => m.i === i)?.fruit.treeId || '') };
        });
        // A reject on a matched fruit of ours goes to Buah gagal instead of staying on the delivery.
        const rejects = d.rejects.filter((r) => !(r.i !== undefined && ms.some((m) => m.line === r.line && m.i === r.i)));
        const { row, ...rest } = d;
        void row;
        const clean = JSON.parse(JSON.stringify({ ...rest, lines, rejects, at }));
        ops.push((b) => b.set(doc(collection(db, 'storeDeliveries')), clean));
        for (const m of ms) {
          if (!d.rejects.some((r) => r.line === m.line && r.i === m.i) || already.has(m.fruit.key)) continue;
          const fb = JSON.parse(JSON.stringify({ treeId: m.fruit.treeId, fruitKey: m.fruit.key, fruitCode: m.fruit.code, pickDate: m.fruit.date, openedDate: d.date, reasons: [], note: 'PO & AP (sheet)', weightG: Math.round(m.fruit.weightG), variety: m.fruit.variety, by: 'Import', source: 'import', at }));
          ops.push((b) => b.set(doc(collection(db, 'fruitFeedback')), fb));
        }
      });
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
    <details className="bg-white rounded-xl border border-slate-200 p-4">
      <summary className="cursor-pointer text-sm font-bold text-slate-900 list-none flex items-center justify-between gap-2">
        {t('sd.imp.title')}
        <span className="text-xs font-normal text-slate-500">{earlier.length ? t('sd.imp.done', { n: earlier.length }) : t('ss2.imp.none')}</span>
      </summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="text-slate-600">{t('sd.imp.how')}</p>
        <input type="file" accept=".xlsx" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} className="block text-sm" />
        {err && <p className="p-2 rounded-lg bg-rose-50 text-rose-900">{err}</p>}
        {found && (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
            <p>{t('sd.imp.found', { n: found.ds.length, from: formatShortDate(found.ds[0].date), to: formatShortDate(found.ds[found.ds.length - 1].date), rej: found.ds.reduce((a, d) => a + d.rejects.length, 0) })}</p>
            <p>{t('sd.imp.matched', { n: found.matches.length, total: found.ds.filter((d) => d.from === 'kebun').reduce((a, d) => a + d.lines.reduce((x, l) => x + (l.weightsKg?.length || 0), 0), 0), rn: rejectMatches.length, rt: farmRejects })}</p>
            {rejectMatches.length > 0 && (
              <>
                <button type="button" onClick={() => setShowMatches((x) => !x)} className="text-xs font-semibold text-emerald-800 hover:underline">
                  {showMatches ? t('sd.imp.hide') : t('sd.imp.show')}
                </button>
                {showMatches && (
                  <ul className="max-h-64 overflow-auto text-xs tabular divide-y divide-slate-200 bg-white rounded border border-slate-200">
                    {rejectMatches.map((m, k) => {
                      const d = found.ds[m.delivery];
                      return (
                        <li key={k} className="px-2 py-1 flex gap-2">
                          <span className="w-16 text-slate-500">{formatShortDate(d.date)}</span>
                          <span className="w-16">{d.lines[m.line].item} {d.lines[m.line].weightsKg![m.i].toLocaleString(locale)} kg</span>
                          <span>→ <strong className="font-mono">{m.fruit.treeId}</strong> {m.fruit.code || ''} ({formatShortDate(m.fruit.date)}, {Math.round(m.fruit.weightG)} g)</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}
            {(earlier.length > 0 || earlierFb.length > 0) && <p className="text-amber-800">{t('sd.imp.replace', { n: earlier.length, f: earlierFb.length })}</p>}
          </div>
        )}
        {(found || state !== 'idle') && <SaveButton state={state} onClick={save} disabled={!found} label={t('sd.imp.save')} />}
      </div>
    </details>
  );
};
