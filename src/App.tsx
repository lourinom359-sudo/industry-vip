import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { AccountView, type AccountSubPanel } from './components/AccountView';
import { AdminPanel } from './components/AdminPanel';
import { AuthView } from './components/AuthView';
import { CatalogView } from './components/CatalogView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { LegalAndInfoPage } from './components/LegalAndInfoModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { TeamView } from './components/TeamView';
import { TopNav } from './components/TopNav';
import { WalletView, type WalletTab } from './components/WalletView';
import { PROVISIONAL_VIP_CATALOG } from './data/catalog';
import { auth } from './firebase/config';
import { fetchProductsCatalog, fetchUserDashboardData } from './services/firestoreService';
import { clearSessionToken, fetchCurrentSession, getStoredSessionToken } from './services/session';
import type {
  AppRoute,
  DepositRecord,
  EquipmentContract,
  IndustrialProduct,
  LanguageCode,
  LedgerTransaction,
  PlatformSettings,
  SupportTicket,
  TeamMemberRecord,
  UserAccount,
  UserNotification,
  WithdrawalRequest,
} from './types/industry';

function IndustryVipApp() {
  const [route, setRoute] = useState<AppRoute>('auth');
  const [lang, setLang] = useState<LanguageCode>('pt');
  const [preselectedProductId, setPreselectedProductId] = useState<string | null>(null);
  const [catalogViewHint, setCatalogViewHint] = useState<'catalog' | 'mine' | undefined>(undefined);
  const [walletTabHint, setWalletTabHint] = useState<WalletTab | undefined>(undefined);
  const [accountPanelHint, setAccountPanelHint] = useState<AccountSubPanel | undefined>(undefined);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserAccount | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [products, setProducts] = useState<IndustrialProduct[]>(PROVISIONAL_VIP_CATALOG);
  const [isCatalogSeeded, setIsCatalogSeeded] = useState(true);

  const [contracts, setContracts] = useState<EquipmentContract[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [ledger, setLedger] = useState<LedgerTransaction[]>([]);
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [team, setTeam] = useState<TeamMemberRecord[]>([]);
  const [platformSettings, setPlatformSettings] = useState<PlatformSettings | undefined>(undefined);

  const isAuthenticated = Boolean(userProfile);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetchProductsCatalog();
      setProducts(res.products);
      setIsCatalogSeeded(res.isSeeded);
    } catch {
      // Keep provisional display if unauthenticated
    }
  }, []);

  const refreshUserData = useCallback(async () => {
    const dash = await fetchUserDashboardData('');
    if (dash.user) {
      setUserProfile(dash.user);
      if (dash.user.preferredLanguage) {
        setLang(dash.user.preferredLanguage);
      }
    }
    if (typeof dash.isAdmin === 'boolean') {
      setIsAdmin(dash.isAdmin);
    }
    setContracts(dash.contracts);
    setDeposits(dash.deposits);
    setWithdrawals(dash.withdrawals);
    setLedger(dash.ledger);
    setNotifications(dash.notifications);
    setTickets(dash.tickets);
    setTeam(dash.team);
    if (dash.settings) {
      setPlatformSettings(dash.settings);
    }
    await refreshCatalog();
  }, [refreshCatalog]);

  const clearAuthState = useCallback(() => {
    setUserProfile(null);
    setIsAdmin(false);
    setContracts([]);
    setDeposits([]);
    setWithdrawals([]);
    setLedger([]);
    setNotifications([]);
    setTickets([]);
    setTeam([]);
    setPlatformSettings(undefined);
    setProducts(PROVISIONAL_VIP_CATALOG);
    setRoute((current) => (current === 'terms' || current === 'privacy' ? current : 'auth'));
  }, []);

  // Bootstrap unified auth state (Phone+Password session token + Firebase Google Admin listener)
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const session = await fetchCurrentSession();
      if (!active) return;
      if (session) {
        setUserProfile(session.user);
        setIsAdmin(session.isAdmin);
        if (session.user.preferredLanguage) {
          setLang(session.user.preferredLanguage);
        }
        try {
          await refreshUserData();
        } catch {
          // Non-fatal fallback
        }
        setRoute((current) => (current === 'auth' ? 'home' : current));
      } else if (!auth.currentUser) {
        clearAuthState();
      }
      setAuthReady(true);
    }

    void restoreSession();

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setFirebaseUser(fbUser);
      if (fbUser) {
        try {
          await refreshUserData();
          setRoute((current) => (current === 'auth' ? 'home' : current));
        } catch {
          // Handled safely
        }
        setAuthReady(true);
      } else if (!getStoredSessionToken()) {
        clearAuthState();
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [clearAuthState, refreshUserData]);

  function handleNavigate(next: AppRoute) {
    if (!isAuthenticated && next !== 'terms' && next !== 'privacy') {
      setRoute('auth');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (next === 'admin' && !isAdmin) {
      setRoute('home');
      return;
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleGoWalletTab(tab: WalletTab) {
    setWalletTabHint(tab);
    handleNavigate('wallet');
  }

  function handleGoBindAccount() {
    setAccountPanelHint('bind');
    handleNavigate('account');
  }

  function handleGoSupport() {
    setAccountPanelHint('support');
    handleNavigate('account');
  }

  async function handleSignOut() {
    clearSessionToken();
    if (firebaseUser || auth.currentUser) {
      await signOut(auth);
    }
    clearAuthState();
    setRoute('auth');
  }

  const isVerified = Boolean(userProfile);
  const unreadCount = notifications.filter((n) => !n.read).length;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#EBF6FA] flex items-center justify-center">
        <div className="text-center space-y-2">
          <p className="font-editorial text-lg font-bold tracking-tight text-[#0F2744]">INDUSTRY VIP</p>
        </div>
      </div>
    );
  }

  // STRICT AUTH GATE: Nobody can view anything inside the platform before registering or logging in
  if (!isAuthenticated) {
    if (route === 'terms' || route === 'privacy') {
      return (
        <LegalAndInfoPage
          page={route}
          lang={lang}
          onBack={() => setRoute('auth')}
          onGoSupport={() => setRoute('auth')}
        />
      );
    }

    return (
      <AuthView
        lang={lang}
        onSuccess={(sessionData) => {
          if (sessionData) {
            setUserProfile(sessionData.user);
            setIsAdmin(sessionData.isAdmin);
          }
          setRoute('home');
          void refreshUserData().catch(() => {});
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#EBF6FA] flex flex-col">
      <TopNav
        route={route}
        onNavigate={handleNavigate}
        isAuthenticated={true}
        isAdmin={isAdmin}
        lang={lang}
        unreadNotifications={unreadCount}
      />

      <main className="flex-1">
        {route === 'home' && (
          <LandingPage
            products={products}
            isSeeded={isCatalogSeeded}
            lang={lang}
            isAuthenticated={true}
            settings={platformSettings}
            unreadNotifications={unreadCount}
            onNavigate={(next) => {
              if (next === 'products') setCatalogViewHint('catalog');
              handleNavigate(next);
            }}
            onGoWalletTab={handleGoWalletTab}
            onGoSupport={handleGoSupport}
            onSelectProduct={(product) => {
              setCatalogViewHint('catalog');
              setPreselectedProductId(product.id);
              handleNavigate('products');
            }}
          />
        )}

        {route === 'products' && (
          <CatalogView
            products={products}
            contracts={contracts}
            isSeeded={isCatalogSeeded}
            user={userProfile}
            isEmailVerified={isVerified}
            lang={lang}
            initialProductId={preselectedProductId}
            initialViewMode={catalogViewHint}
            onClearInitialProduct={() => setPreselectedProductId(null)}
            onClearInitialViewMode={() => setCatalogViewHint(undefined)}
            onRequireAuth={() => handleNavigate('auth')}
            onGoWallet={() => handleGoWalletTab('deposit')}
            onGoSupport={handleGoSupport}
            onPurchaseSuccess={() => {
              void refreshUserData();
            }}
          />
        )}

        {route === 'team' && userProfile && (
          <TeamView user={userProfile} team={team} lang={lang} onGoSupport={handleGoSupport} />
        )}

        {route === 'wallet' && userProfile && (
          <WalletView
            user={userProfile}
            isEmailVerified={isVerified}
            deposits={deposits}
            withdrawals={withdrawals}
            ledger={ledger}
            lang={lang}
            settings={platformSettings}
            initialTab={walletTabHint}
            onClearInitialTab={() => setWalletTabHint(undefined)}
            onGoBindAccount={handleGoBindAccount}
            onBack={() => handleNavigate('account')}
            onRefreshData={() => {
              void refreshUserData();
            }}
          />
        )}

        {route === 'account' && userProfile && (
          <AccountView
            user={userProfile}
            isAdmin={isAdmin}
            isEmailVerified={isVerified}
            contracts={contracts}
            notifications={notifications}
            tickets={tickets}
            lang={lang}
            settings={platformSettings}
            initialPanel={accountPanelHint}
            onClearInitialPanel={() => setAccountPanelHint(undefined)}
            onChangeLang={setLang}
            onNavigate={handleNavigate}
            onGoWalletTab={handleGoWalletTab}
            onRefreshData={() => {
              void refreshUserData();
            }}
            onSignOut={handleSignOut}
          />
        )}

        {route === 'admin' && isAdmin && (
          <AdminPanel
            products={products}
            isSeeded={isCatalogSeeded}
            lang={lang}
            settings={platformSettings}
            onBack={() => handleNavigate('home')}
            onRefreshCatalog={() => void refreshUserData()}
          />
        )}

        {(route === 'about' || route === 'help' || route === 'terms' || route === 'privacy') && (
          <LegalAndInfoPage
            page={route}
            lang={lang}
            onBack={() => handleNavigate('home')}
            onGoSupport={() => handleNavigate('account')}
          />
        )}
      </main>

      <MobileBottomNav
        route={route}
        onNavigate={(next) => {
          if (next === 'products') setCatalogViewHint('mine');
          handleNavigate(next);
        }}
        lang={lang}
        isAuthenticated={true}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <IndustryVipApp />
    </ErrorBoundary>
  );
}
