import React from 'react';
import { useT } from '../i18n';
import { storeUrl } from '../lib/router';
import { Link } from './Link';

/** The Stock tab's two stocks: the farm's warehouse (pupuk, obat) and the shop's fruit. */
export const StockTabs: React.FC<{ store: boolean }> = ({ store }) => {
  const { t } = useT();
  const cls = (on: boolean) => `flex-1 sm:flex-none text-center px-4 py-2 rounded-md text-sm font-semibold ${on ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
  return (
    <nav aria-label={t('ss2.stocks')} className="mb-4 flex sm:inline-flex gap-1 p-1 rounded-lg bg-slate-200/70">
      <Link to="/stock" replace aria-current={!store ? 'page' : undefined} className={cls(!store)}>
        {t('ss2.farm')}
      </Link>
      <Link to={storeUrl()} replace aria-current={store ? 'page' : undefined} className={cls(store)}>
        {t('ss2.title')}
      </Link>
    </nav>
  );
};
