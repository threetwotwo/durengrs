import React, { lazy, Suspense, useEffect, useRef } from 'react';
import { FarmProvider, useFarm } from './context/FarmContext';
import { Header, BottomNav } from './components/Header';
import { Dashboard } from './components/Dashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TAB_TITLES, goBack, navigate, useRoute } from './lib/router';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { useT } from './i18n';
import { parseRecordKey } from './lib/fieldLog';
import { useSession } from './lib/auth';
import { NoAccessScreen, SignInScreen } from './components/SignIn';
import { StockTabs } from './components/StockTabs';

const TreesPage = lazy(() => import('./components/TreesPage').then((m) => ({ default: m.TreesPage })));
const TreeDetailView = lazy(() => import('./components/TreeDetailView').then((m) => ({ default: m.TreeDetailView })));
const VariantsPage = lazy(() => import('./components/VariantsPage').then((m) => ({ default: m.VariantsPage })));
const ReportDetailView = lazy(() => import('./components/ReportDetailView').then((m) => ({ default: m.ReportDetailView })));
const RecordDetailView = lazy(() => import('./components/RecordDetailView').then((m) => ({ default: m.RecordDetailView })));
const ReportsPage = lazy(() => import('./components/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SchedulePage = lazy(() => import('./components/SchedulePage').then((m) => ({ default: m.SchedulePage })));
const HarvestPage = lazy(() => import('./components/HarvestPage').then((m) => ({ default: m.HarvestPage })));
const FruitsPage = lazy(() => import('./components/FruitsPage').then((m) => ({ default: m.FruitsPage })));
const PricesPage = lazy(() => import('./components/PricesPage').then((m) => ({ default: m.PricesPage })));
const GradeBoardPage = lazy(() => import('./components/GradeBoardPage').then((m) => ({ default: m.GradeBoardPage })));
const StockPage = lazy(() => import('./components/StockPage').then((m) => ({ default: m.StockPage })));
const KupasPage = lazy(() => import('./components/KupasPage').then((m) => ({ default: m.KupasPage })));
const FruitPage = lazy(() => import('./components/FruitsPage').then((m) => ({ default: m.FruitPage })));
const GuidePage = lazy(() => import('./components/GuidePage').then((m) => ({ default: m.GuidePage })));
const ProblemsPage = lazy(() => import('./components/Problems').then((m) => ({ default: m.ProblemsPage })));
const ProblemPage = lazy(() => import('./components/ProblemPage').then((m) => ({ default: m.ProblemPage })));
const CountPage = lazy(() => import('./components/CountPage').then((m) => ({ default: m.CountPage })));
const MorePage = lazy(() => import('./components/MorePage').then((m) => ({ default: m.MorePage })));
const FailedPage = lazy(() => import('./components/FailedPage').then((m) => ({ default: m.FailedPage })));
const FailDetail = lazy(() => import('./components/FailedPage').then((m) => ({ default: m.FailDetail })));
const StoreStockPage = lazy(() => import('./components/StoreStockPage').then((m) => ({ default: m.StoreStockPage })));
const QcStationPage = lazy(() => import('./components/QcStationPage').then((m) => ({ default: m.QcStationPage })));
const WorkersPage = lazy(() => import('./components/WorkersPage').then((m) => ({ default: m.WorkersPage })));

const AppContent: React.FC = () => {
  const { loading, error, slowConnection } = useFarm();
  const { t, lang } = useT();
  const route = useRoute();
  const mainRef = useRef<HTMLElement>(null);

  // Unknown URL -> dashboard (replace, so Back does not bounce through the bad URL).
  useEffect(() => {
    if (!route.known) navigate('/', { replace: true });
  }, [route.known, route.path]);

  // New page: scroll to top, update the tab title, move keyboard/screen-reader focus to the content.
  useEffect(() => {
    window.scrollTo(0, 0);
    document.title = `${route.treeId ? t('app.title.tree', { id: route.treeId }) : route.reportId ? t('app.title.report') : route.pageKey === 'count' ? t('count.title') : route.fruitCode ? route.fruitCode : route.failed || (route.failId && route.tab === 'harvest') ? t('fg.title') : route.prices ? t('mp.title') : route.fruits ? t('fr.title') : t(TAB_TITLES[route.tab])} · Cilowong`;
    mainRef.current?.focus({ preventScroll: true });
  }, [route.pageKey, lang]);

  // The shop team's grading page stands alone: no tabs, nothing else of the app.
  if (route.tab === 'qc')
    return (
      <div className="min-h-screen bg-slate-100 text-slate-900 font-sans">
        {error && <div role="alert" className="bg-rose-600 text-white px-4 py-2 text-sm font-medium">{error}</div>}
        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-2.5" role="status">
            <RefreshCw className="w-7 h-7 text-emerald-600 animate-spin" />
            <p className="text-sm font-medium text-slate-600">{t('app.loading')}</p>
          </div>
        ) : (
          <ErrorBoundary key={lang} resetKey={route.pageKey}>
            <Suspense fallback={<div className="m-4 h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />}>
              <QcStationPage fruitKey={route.fruitCode} fail={route.qcFail} failId={route.failId} store={route.store} />
            </Suspense>
          </ErrorBoundary>
        )}
      </div>
    );

  return (
    <div className="min-h-screen flex flex-col bg-slate-100 text-slate-900 font-sans">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          mainRef.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:px-3 focus:py-2 focus:rounded-lg focus:bg-white focus:text-slate-900"
      >
        {t('app.skip')}
      </a>
      <Header />

      {error && (
        <div role="alert" className="bg-rose-600 text-white px-4 py-2 text-sm font-medium">
          <div className="flex items-center gap-2 max-w-7xl mx-auto w-full">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        </div>
      )}

      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-5 pb-24 md:pb-5 outline-none"
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[50vh] space-y-2.5" role="status">
            <RefreshCw className="w-7 h-7 text-emerald-600 animate-spin" />
            <p className="text-sm font-medium text-slate-600">{t('app.loading')}</p>
            {slowConnection && <p className="text-sm text-amber-800 max-w-xs text-center">{t('app.slow')}</p>}
          </div>
        ) : (
          <ErrorBoundary key={lang} resetKey={route.pageKey}>
            <Suspense fallback={<div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />}>
              {route.tab === 'dashboard' && <Dashboard />}
              {route.tab === 'grades' && <GradeBoardPage />}
              {route.tab === 'prices' && <PricesPage />}
              {route.tab === 'more' && <MorePage />}
              {route.tab === 'access' && <WorkersPage tab="access" />}
              {route.tab === 'harvest' && (route.failId ? <FailDetail key={route.failId} id={route.failId} /> : route.failed ? <FailedPage /> : route.kupas ? <KupasPage /> : route.fruitCode ? <FruitPage key={route.fruitCode} fruitKey={route.fruitCode} /> : route.fruits ? <FruitsPage /> : <HarvestPage />)}
              {route.tab === 'schedule' && <SchedulePage />}
              {route.tab === 'trees' &&
                (route.pageKey === 'count' ? (
                  <CountPage />
                ) : route.treeId ? (
                  <TreeDetailView key={route.treeId} treeId={route.treeId} onBack={() => goBack('/trees')} />
                ) : (
                  <TreesPage />
                ))}
              {route.tab === 'variants' && <VariantsPage />}
              {route.tab === 'reports' &&
                (route.reportId ? (
                  parseRecordKey(route.reportId) ? (
                    <RecordDetailView key={route.reportId} {...parseRecordKey(route.reportId)!} />
                  ) : (
                    <ReportDetailView key={route.reportId} reportId={route.reportId} />
                  )
                ) : (
                  <ReportsPage />
                ))}
              {route.tab === 'problems' && (route.caseId ? <ProblemPage key={route.caseId} caseId={route.caseId} /> : <ProblemsPage />)}
              {route.tab === 'workers' && <WorkersPage />}
              {route.tab === 'stock' && (
                <>
                  <StockTabs store={route.store} />
                  {route.store ? <StoreStockPage /> : <StockPage />}
                </>
              )}
              {route.tab === 'guide' && <GuidePage />}
            </Suspense>
          </ErrorBoundary>
        )}
      </main>

      <BottomNav />

      <footer className="hidden md:block bg-white border-t border-slate-200 py-3 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">{t('app.footer')}</div>
      </footer>
    </div>
  );
};

/**
 * Signed in with Google and with a role (lib/auth.ts): admins get the whole app; the shop team only the QC page
 * (any other address goes there); anyone else sees that they have no access yet.
 */
export default function App() {
  const session = useSession();
  const route = useRoute();
  const shop = session.status === 'signedIn' && session.role === 'shop';
  useEffect(() => {
    if (shop && route.tab !== 'qc') navigate('/qc', { replace: true });
  }, [shop, route.tab]);
  if (session.status === 'loading') return <SignInScreen loading />;
  if (session.status === 'signedOut') return <SignInScreen />;
  if (!session.role) return <NoAccessScreen email={session.user?.email || ''} />;
  if (shop && route.tab !== 'qc') return <SignInScreen loading />;
  return (
    <FarmProvider scope={shop ? 'qc' : 'full'}>
      <AppContent />
    </FarmProvider>
  );
}
