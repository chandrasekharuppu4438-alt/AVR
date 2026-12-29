import { Suspense, lazy, useEffect, useState } from 'react';
import { AjaStoreProvider } from './context/AjaStoreContext';
import { FirebaseAuthProvider } from './context/FirebaseAuthContext';
import { CrmProvider } from './context/CrmContext';
import { BookingProvider } from './context/BookingContext';
import { FinancialProvider } from './context/FinancialContext';
import { HierarchyProvider } from './context/HierarchyContext';
import { OperationsProvider } from './context/OperationsContext';
import { GovernanceProvider } from './context/GovernanceContext';
import { ReadinessProvider } from './context/ReadinessContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { PublicWebsite } from './components/public/PublicWebsite';
import { ToastStack } from './components/shared/ToastStack';
import { Skeleton } from './components/ui';
import { getPublicReleaseCapabilities } from './lib/publicReleaseConfig';
import { AppView, PortalTab } from './types/aja';

const DashboardPortal = lazy(() =>
  import('./components/portal/DashboardPortal').then((mod) => ({
    default: mod.DashboardPortal,
  }))
);

function PortalLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-auto flex min-h-screen max-w-[1280px] flex-col gap-6 px-6 py-12"
    >
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
      <Skeleton className="h-72 w-full" />
      <span className="sr-only">Loading executive portal...</span>
    </div>
  );
}

export default function App() {
  const capabilities = getPublicReleaseCapabilities();
  const [view, setView] = useState<AppView>('PUBLIC');
  const [portalTab, setPortalTab] = useState<PortalTab>('overview');

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [view]);

  const handleOpenPortal = (initialTab: PortalTab = 'overview') => {
    if (!capabilities.allowPortalAccess) {
      return;
    }
    setPortalTab(initialTab);
    setView('PORTAL');
  };

  const handleExitToPublic = () => {
    setView('PUBLIC');
  };

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AjaStoreProvider>
          <FirebaseAuthProvider>
            <CrmProvider>
              <BookingProvider>
                <FinancialProvider>
                  <HierarchyProvider>
                    <OperationsProvider>
                      <GovernanceProvider>
                        <ReadinessProvider>
                          <div className="min-h-screen bg-[var(--aja-bg)] text-[var(--aja-text)] transition-colors">
                            {view === 'PUBLIC' || !capabilities.allowPortalAccess ? (
                              <PublicWebsite onOpenPortal={handleOpenPortal} />
                            ) : (
                              <Suspense fallback={<PortalLoadingFallback />}>
                                <DashboardPortal
                                  initialTab={portalTab}
                                  onExitToPublic={handleExitToPublic}
                                />
                              </Suspense>
                            )}
                            <ToastStack />
                          </div>
                        </ReadinessProvider>
                      </GovernanceProvider>
                    </OperationsProvider>
                  </HierarchyProvider>
                </FinancialProvider>
              </BookingProvider>
            </CrmProvider>
          </FirebaseAuthProvider>
        </AjaStoreProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
