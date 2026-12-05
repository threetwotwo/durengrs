import React, { useState } from 'react';
import { AlertTriangle, Check, Image as ImageIcon, Loader2 } from 'lucide-react';
import { deleteDoc, deleteField, doc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useT } from '../i18n';
import { type MarketPrice, type PriceType, formOf, isPending, perKgOf, shownPrice } from '../lib/market';
import { formatShortDate } from '../lib/treatments';

const rp = (n?: number) => (n === undefined ? '' : `Rp${Math.round(n).toLocaleString('id-ID')}`);

/**
 * "Perlu dicek" (top of Harga pasar, only when something is flagged): each doubtful price with why (far from what
 * the vendor usually asks, a fixed-price vendor changed, cheaper than a variety it is usually dearer than), and one
 * tap to settle it: a normal price (it counts), a promo or a bulk price (shown as an offer), or misread (deleted).
 * Until then it isn't counted in the market price or the suggestion. The same can be answered on WhatsApp.
 */
export const PriceReview: React.FC<{ prices: MarketPrice[]; names: (code: string) => string }> = ({ prices, names }) => {
  const { t } = useT();
  const list = prices.filter(isPending).sort((a, b) => b.date.localeCompare(a.date) || (a.vendor || '').localeCompare(b.vendor || ''));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(false);
  if (!list.length) return null;
  const settle = async (p: MarketPrice, as: PriceType | 'wrong') => {
    setBusy(p.id);
    setError(false);
    try {
      if (as === 'wrong') await deleteDoc(doc(db, 'marketPrices', p.id));
      else
        await updateDoc(doc(db, 'marketPrices', p.id), {
          priceType: as === 'regular' ? deleteField() : as,
          checked: { at: new Date().toISOString(), as, by: 'webapp' },
        });
    } catch (e) {
      console.error('Price check failed:', e);
      setError(true);
    } finally {
      setBusy(null);
    }
  };
  const reason = (r: NonNullable<MarketPrice['flag']>['reasons'][number]) =>
    r.code === 'vendorMove'
      ? t('mp.flag.vendorMove', { pct: `${r.pct! > 0 ? '+' : ''}${r.pct}`, usual: rp(r.usual) })
      : r.code === 'fixedVendor'
        ? t('mp.flag.fixedVendor', { pct: `${r.pct! > 0 ? '+' : ''}${r.pct}`, usual: rp(r.usual) })
        : t('mp.flag.orderFlip', { v: r.below || '' });
  const btn = 'min-h-9 px-3 rounded-lg text-sm font-semibold border transition-colors active:scale-95 disabled:opacity-50';
  return (
    <section aria-label={t('mp.flag.title')} className="bg-white rounded-xl border border-amber-300 shadow-xs overflow-hidden">
      <h2 className="flex items-center gap-2 px-3 py-2.5 bg-amber-50 border-b border-amber-200 text-sm font-bold text-amber-950">
        <AlertTriangle className="w-4 h-4 text-amber-600" />
        {t('mp.flag.title')} <span className="font-normal text-amber-800">· {list.length}</span>
        <span className="ml-auto text-xs font-normal text-amber-800 hidden sm:inline">{t('mp.flag.hint')}</span>
      </h2>
      <ul className="divide-y divide-slate-100">
        {list.map((p) => {
          const per = perKgOf(p);
          return (
            <li key={p.id} className="px-3 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-64">
                <p className="text-sm text-slate-900">
                  <strong>{p.vendor || '—'}</strong> · {p.varietyCode ? names(p.varietyCode) : p.variety} {formOf(p) === 'kupas' ? `(${t('mp.form.kupas')})` : ''}
                  <span className="ml-2 font-bold tabular">{per ? `${rp(shownPrice(formOf(p), per))}${formOf(p) === 'kupas' ? '/400g' : '/kg'}` : rp(p.price)}</span>
                  <span className="ml-2 text-xs text-slate-500">{formatShortDate(p.date)}</span>
                  {p.photo?.url && (
                    <a href={p.photo.url} target="_blank" rel="noreferrer" className="ml-1 inline-flex align-middle p-1 rounded text-slate-500 hover:bg-slate-100" title={t('mp.source')}>
                      <ImageIcon className="w-3.5 h-3.5" />
                    </a>
                  )}
                </p>
                <p className="mt-1 flex flex-wrap gap-1.5">
                  {p.flag!.reasons.map((r, i) => (
                    <span key={i} className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[11px] font-semibold">{reason(r)}</span>
                  ))}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('mp.flag.as')}>
                {busy === p.id ? (
                  <Loader2 className="w-5 h-5 animate-spin text-slate-400 m-2" />
                ) : (
                  <>
                    <button type="button" onClick={() => settle(p, 'regular')} className={`${btn} border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700`}>
                      <Check className="inline w-4 h-4 -mt-0.5 mr-1" />
                      {t('mp.flag.regular')}
                    </button>
                    <button type="button" onClick={() => settle(p, 'promo')} className={`${btn} border-slate-300 text-slate-700 hover:bg-slate-50`}>{t('mp.offer.promo')}</button>
                    <button type="button" onClick={() => settle(p, 'bulk')} className={`${btn} border-slate-300 text-slate-700 hover:bg-slate-50`}>{t('mp.offer.bulk')}</button>
                    <button type="button" onClick={() => window.confirm(t('mp.flag.wrong.confirm')) && settle(p, 'wrong')} className={`${btn} border-transparent text-rose-700 hover:bg-rose-50`}>{t('mp.flag.wrong')}</button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="px-3 pb-2 text-xs text-rose-700">{t('rec.saveError')}</p>}
    </section>
  );
};
