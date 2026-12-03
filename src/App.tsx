import React, { useState, useEffect, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { CompanyProvider } from './context/CompanyContext.tsx';
import { CustomizerProvider, useCustomizer } from './context/CustomizerContext.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Footer } from './components/Footer.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton.tsx';
import { OnboardingGuideProvider } from './components/OnboardingGuide.tsx';
import { SystemPageWrapper, type PageChromeConfig } from './components/SystemPageWrapper.tsx';
import { Lock, ArrowLeft, Eye, Sun, Moon, RotateCcw } from 'lucide-react';

// Pages
import { HomePage } from './pages/HomePage.tsx';
import { PropertiesPage } from './pages/PropertiesPage.tsx';
import { PropertyDetailPage } from './pages/PropertyDetailPage.tsx';
import { MapPage } from './pages/MapPage.tsx';
import { ServicesPage } from './pages/ServicesPage.tsx';
import { SubmitPropertyPage } from './pages/SubmitPropertyPage.tsx';
import { ContactPage } from './pages/ContactPage.tsx';
import { ClientDashboardPage } from './pages/ClientDashboardPage.tsx';
import { AgentDashboardPage } from './pages/AgentDashboardPage.tsx';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage.tsx';
import { TradespersonDashboardPage } from './pages/TradespersonDashboardPage.tsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.tsx';
import { AgentsPage } from './pages/AgentsPage.tsx';
import { BlogPage } from './pages/BlogPage.tsx';
import { DynamicPage } from './pages/DynamicPage.tsx';

function AuthGateCard({
  title,
  message,
  onLogin,
  onHome
}: {
  title: string;
  message: string;
  onLogin?: () => void;
  onHome: () => void;
}) {
  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6 bg-stone-50 dark:bg-stone-950">
      <div className="max-w-md w-full bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-8 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="font-serif text-xl font-bold text-stone-900 dark:text-white">{title}</h2>
        <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">{message}</p>
        <div className="flex items-center justify-center gap-3 pt-2">
          {onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="px-5 py-2.5 bg-stone-900 dark:bg-amber-600 hover:bg-stone-800 dark:hover:bg-amber-500 text-amber-300 dark:text-stone-950 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              Sign In
            </button>
          )}
          <button
            type="button"
            onClick={onHome}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function AppContent() {
  const [currentPath, setCurrentPath] = useState(window.location.pathname || '/');
  const [currentSearch, setCurrentSearch] = useState(window.location.search || '');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [chromeOverrides, setChromeOverrides] = useState<PageChromeConfig>({
    showHeader: true,
    showFooter: true
  });

  const { user, isLoading, isSuperAdmin, isStaff, isAgent, isEmployee, roleDefinition } = useAuth();
  const {
    setActiveThemeScope,
    livePreviewEnabled,
    effectiveMode,
    toggleThemeMode,
    discardPreview,
    resetToDefaults
  } = useCustomizer();
  const [resettingDefaults, setResettingDefaults] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setCurrentPath(window.location.pathname || '/');
      setCurrentSearch(window.location.search || '');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Reset header/footer visibility overrides whenever route changes
  useEffect(() => {
    setChromeOverrides({ showHeader: true, showFooter: true });
  }, [currentPath]);

  const handleChromeConfig = useCallback((cfg: PageChromeConfig) => {
    setChromeOverrides(cfg);
  }, []);

  // Synchronize theme scope with active portal / dashboard route
  useEffect(() => {
    if (currentPath.startsWith('/admin')) {
      setActiveThemeScope(isSuperAdmin ? 'superadmin' : 'admin');
    } else if (currentPath.startsWith('/agent')) {
      setActiveThemeScope('agent');
    } else if (currentPath.startsWith('/employee')) {
      setActiveThemeScope('employee');
    } else if (currentPath.startsWith('/client')) {
      setActiveThemeScope('client');
    } else {
      setActiveThemeScope('public');
    }
  }, [currentPath, isSuperAdmin, setActiveThemeScope]);

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
    const [pathname, searchPart] = path.split('?');
    setCurrentPath(pathname || '/');
    setCurrentSearch(searchPart ? `?${searchPart}` : '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openLoginModal = (tab: 'login' | 'register' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  };

  const renderProtected = (
    allowed: boolean,
    component: React.ReactNode,
    deniedMessage: string
  ) => {
    if (isLoading) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-8">
          <div className="w-8 h-8 border-4 border-amber-600 border-t-transparent rounded-full animate-spin" />
        </div>
      );
    }
    if (!user) {
      return (
        <AuthGateCard
          title="Authentication Required"
          message="Please sign in with an authorized account to access this workspace."
          onLogin={() => openLoginModal('login')}
          onHome={() => navigate('/')}
        />
      );
    }
    if (!allowed) {
      return (
        <AuthGateCard
          title="Access Restricted"
          message={deniedMessage}
          onHome={() => navigate('/')}
        />
      );
    }
    return component;
  };

  // Route matching
  const renderCurrentPage = () => {
    if (currentPath === '/' || currentPath === '') {
      return (
        <HomePage
          navigate={navigate}
          openLoginModal={() => openLoginModal('login')}
          onChromeConfig={handleChromeConfig}
        />
      );
    }

    if (currentPath === '/properties') {
      const searchParams = new URLSearchParams(window.location.search);
      const cat = searchParams.get('category') || undefined;
      return (
        <SystemPageWrapper slug="properties" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => (
            <PropertiesPage
              navigate={navigate}
              initialCategory={cat}
              pageCustomConfig={page?.customConfig}
            />
          )}
        </SystemPageWrapper>
      );
    }

    if (currentPath.startsWith('/properties/')) {
      const idOrSlug = currentPath.replace('/properties/', '').replace(/\/$/, '');
      return (
        <PropertyDetailPage
          idOrSlug={idOrSlug}
          navigate={navigate}
          openLoginModal={() => openLoginModal('login')}
        />
      );
    }

    if (currentPath === '/map') {
      return (
        <SystemPageWrapper slug="map" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => <MapPage navigate={navigate} pageCustomConfig={page?.customConfig} />}
        </SystemPageWrapper>
      );
    }

    if (currentPath === '/services') {
      return (
        <SystemPageWrapper slug="services" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => (
            <ServicesPage
              navigate={navigate}
              openLoginModal={() => openLoginModal('register')}
              pageCustomConfig={page?.customConfig}
            />
          )}
        </SystemPageWrapper>
      );
    }

    if (currentPath === '/submit-property') {
      return (
        <SystemPageWrapper slug="submit-property" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => (
            <SubmitPropertyPage
              navigate={navigate}
              openLoginModal={() => openLoginModal('login')}
              pageCustomConfig={page?.customConfig}
            />
          )}
        </SystemPageWrapper>
      );
    }

    if (currentPath === '/contact') {
      return (
        <SystemPageWrapper slug="contact" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => <ContactPage pageCustomConfig={page?.customConfig} />}
        </SystemPageWrapper>
      );
    }

    if (currentPath === '/agents') {
      return (
        <SystemPageWrapper slug="agents" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => <AgentsPage navigate={navigate} pageCustomConfig={page?.customConfig} />}
        </SystemPageWrapper>
      );
    }

    if (currentPath.startsWith('/agents/')) {
      const agentId = currentPath.replace('/agents/', '').replace(/\/$/, '');
      return <AgentsPage agentId={agentId} navigate={navigate} />;
    }

    if (currentPath === '/blog') {
      return (
        <SystemPageWrapper slug="blog" navigate={navigate} onChromeConfig={handleChromeConfig}>
          {(page) => <BlogPage navigate={navigate} pageCustomConfig={page?.customConfig} />}
        </SystemPageWrapper>
      );
    }

    if (currentPath.startsWith('/blog/')) {
      const slug = currentPath.replace('/blog/', '').replace(/\/$/, '');
      return <BlogPage slug={slug} navigate={navigate} />;
    }

    if (['/about', '/careers', '/privacy-policy', '/terms-and-conditions'].includes(currentPath)) {
      const slug = currentPath.replace(/^\//, '');
      return <DynamicPage slug={slug} navigate={navigate} onChromeConfig={handleChromeConfig} />;
    }

    if (currentPath.startsWith('/p/')) {
      const slug = currentPath.replace('/p/', '').replace(/\/$/, '');
      return <DynamicPage slug={slug} navigate={navigate} onChromeConfig={handleChromeConfig} />;
    }

    if (currentPath === '/client') {
      return renderProtected(
        !!user,
        <ClientDashboardPage navigate={navigate} currentSearch={currentSearch} />,
        'Please sign in to access your Client Portal.'
      );
    }

    if (currentPath === '/agent') {
      return renderProtected(
        isAgent || isStaff,
        <AgentDashboardPage navigate={navigate} />,
        'Your current role does not have Agent Workspace access.'
      );
    }

    if (currentPath === '/employee') {
      return renderProtected(
        isEmployee || isStaff,
        <EmployeeDashboardPage navigate={navigate} />,
        'Your current role does not have Employee Portal access.'
      );
    }

    if (currentPath === '/tradesperson') {
      return renderProtected(
        !!user,
        <TradespersonDashboardPage navigate={navigate} />,
        'Sign in with a verified contractor account to access the Tradesperson Dashboard.'
      );
    }

    if (currentPath.startsWith('/admin')) {
      const canEnterAdmin =
        isSuperAdmin ||
        (isStaff && (!roleDefinition || ['admin', 'superadmin'].includes(roleDefinition.dashboardAccess || 'admin')));
      return renderProtected(
        canEnterAdmin,
        <AdminDashboardPage navigate={navigate} />,
        'Your role is configured for an operational workspace rather than the Administrative Console.'
      );
    }

    // Dynamic CMS slug fallback for custom top-level paths
    const cleanSlug = currentPath.replace(/^\/|\/$/g, '');
    if (cleanSlug && !cleanSlug.includes('/')) {
      return <DynamicPage slug={cleanSlug} navigate={navigate} onChromeConfig={handleChromeConfig} />;
    }

    return (
      <HomePage
        navigate={navigate}
        openLoginModal={() => openLoginModal('login')}
        onChromeConfig={handleChromeConfig}
      />
    );
  };

  const isAdminTab = currentPath.startsWith('/admin');

  return (
    <OnboardingGuideProvider navigate={navigate} currentPath={currentPath}>
      <div
        style={{ backgroundColor: 'var(--theme-bg, #fafaf9)', color: 'var(--theme-text, #1c1917)' }}
        className="flex flex-col min-h-screen w-full max-w-full overflow-x-clip transition-colors duration-200"
      >
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        {!isAdminTab && chromeOverrides.showHeader && (
          <Navbar
            currentPath={currentPath}
            navigate={navigate}
            openLoginModal={() => openLoginModal('login')}
          />
        )}

        <main className="flex-1 w-full max-w-full animate-page-enter" key={currentPath}>
          {renderCurrentPage()}
        </main>

      {!isAdminTab && chromeOverrides.showFooter && <Footer navigate={navigate} />}
      {!isAdminTab && <FloatingWhatsAppButton />}

      {livePreviewEnabled && !isAdminTab && (
        <div
          role="region"
          aria-label="Live theme preview controls"
          className="fixed bottom-4 left-4 z-50 flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-500/60 bg-stone-950/95 text-stone-100 shadow-2xl text-xs backdrop-blur-md"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
            <Eye className="w-3.5 h-3.5" />
            <span>Live Theme Preview</span>
          </span>
          <button
            type="button"
            onClick={toggleThemeMode}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-100 border border-stone-700 cursor-pointer font-medium"
          >
            {effectiveMode === 'dark' ? <Sun className="w-3 h-3 text-amber-400" /> : <Moon className="w-3 h-3 text-amber-300" />}
            <span>{effectiveMode === 'dark' ? 'Switch Light' : 'Switch Dark'}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-stone-950 font-bold cursor-pointer"
          >
            Back to Customizer
          </button>
          <button
            type="button"
            disabled={resettingDefaults}
            onClick={async () => {
              setResettingDefaults(true);
              try {
                await resetToDefaults();
              } finally {
                setResettingDefaults(false);
              }
            }}
            title="Clear customizer settings and revert site to original branding defaults"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-950/80 hover:bg-rose-900 text-rose-200 border border-rose-700/60 font-semibold cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{resettingDefaults ? 'Resetting...' : 'Reset to Defaults'}</span>
          </button>
          <button
            type="button"
            onClick={discardPreview}
            title="Exit live preview"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-stone-300 hover:text-white hover:bg-stone-800 cursor-pointer"
          >
            <span>Exit</span>
          </button>
        </div>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        defaultTab={authModalTab}
        onSuccess={(loggedInUser) => {
          if (currentPath === '/' && loggedInUser) {
            if (loggedInUser.role === 'Sales Agent') navigate('/agent');
            else if (loggedInUser.role === 'Employee') navigate('/employee');
          }
        }}
      />
      </div>
    </OnboardingGuideProvider>
  );
}

class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'An unexpected rendering error occurred.'
    };
  }

  handleResetAndReload = () => {
    try {
      Object.keys(localStorage).forEach(key => {
        if (key.startsWith('rea_')) {
          localStorage.removeItem(key);
        }
      });
    } catch {
      // Ignore storage restrictions in embedded iframes
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-stone-50 text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl shadow-lg p-7 text-center">
            <h1 className="font-serif text-2xl font-bold text-stone-900 mb-2">
              Unable to display this view
            </h1>
            <p className="text-sm text-stone-600 mb-6">
              {this.state.message || 'Something went wrong while rendering the page.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors"
              >
                Reload Page
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="px-4 py-2.5 rounded-xl bg-stone-100 text-stone-700 text-sm font-medium hover:bg-stone-200 transition-colors"
              >
                Reset Cached State
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  return (
    <RootErrorBoundary>
      <AuthProvider>
        <CompanyProvider>
          <CustomizerProvider>
            <AppContent />
          </CustomizerProvider>
        </CompanyProvider>
      </AuthProvider>
    </RootErrorBoundary>
  );
}
