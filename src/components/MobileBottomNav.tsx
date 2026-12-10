import { Coins, Home, User, Users } from 'lucide-react';
import type { AppRoute, LanguageCode } from '../types/industry';

interface MobileBottomNavProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  lang: LanguageCode;
  isAuthenticated: boolean;
}

export function MobileBottomNav({
  route,
  onNavigate,
  lang,
  isAuthenticated,
}: MobileBottomNavProps) {
  const isPt = lang === 'pt';

  // Exact 4-tab bottom navigation matching Screenshots 150031, 150041, 150059, 150256, 150311
  const tabs: { id: AppRoute; label: string; icon: typeof Home }[] = [
    { id: 'home', label: isPt ? 'Lar' : 'Home', icon: Home },
    { id: 'products', label: isPt ? 'Meus produtos' : 'My products', icon: Coins },
    { id: 'team', label: isPt ? 'Equipe' : 'Team', icon: Users },
    { id: isAuthenticated ? 'account' : 'auth', label: isPt ? 'Meu' : 'Me', icon: User },
  ];

  return (
    <nav
      aria-label="Menu inferior móvel"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#CBE5F2] pb-safe"
    >
      <div className="grid grid-cols-4 h-16 items-center">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            route === tab.id ||
            (tab.id === 'account' && route === 'wallet') ||
            (tab.id === 'auth' && route === 'auth');
          return (
            <button
              key={tab.label}
              type="button"
              onClick={() => onNavigate(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                isActive ? 'text-[#0F2744] font-semibold' : 'text-slate-500 hover:text-[#0F2744]'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
              <span className="text-[11px] font-medium tracking-tight truncate max-w-full">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
