import { TRANSLATIONS } from '../i18n/translations';
import type { AppRoute, LanguageCode } from '../types/industry';

interface TopNavProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
  lang: LanguageCode;
  unreadNotifications: number;
}

export function TopNav({
  route,
  onNavigate,
  isAuthenticated,
  isAdmin,
  lang,
  unreadNotifications,
}: TopNavProps) {
  const t = TRANSLATIONS[lang];

  const navItems: { id: AppRoute; label: string }[] = isAuthenticated
    ? [
        { id: 'home', label: t.nav.home },
        { id: 'products', label: t.nav.products },
        { id: 'team', label: t.nav.team },
        { id: 'wallet', label: t.nav.wallet },
        ...(isAdmin
          ? [{ id: 'admin' as AppRoute, label: t.nav.admin }]
          : [{ id: 'help' as AppRoute, label: t.nav.support }]),
      ]
    : [
        { id: 'home', label: t.nav.home },
        { id: 'products', label: t.nav.products },
        { id: 'about', label: t.nav.about },
        { id: 'help', label: t.nav.support },
      ];

  return (
    <header className="hidden md:block sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#CBE5F2]">
      {/* Desktop Top Bar */}
      <div className="hidden md:flex max-w-5xl mx-auto h-16 px-6 items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-editorial text-lg font-bold tracking-tight text-[#0F2744] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-600 rounded"
        >
          INDUSTRY VIP
        </button>

        <nav className="flex items-center gap-6" aria-label="Navegação principal">
          {navItems.map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 border-b-2 ${
                  active
                    ? 'text-[#0F2744] border-[#2B7A96]'
                    : 'text-slate-600 border-transparent hover:text-[#0F2744]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#103D6E] rounded-lg hover:bg-[#0B2A4D] transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.account}
              {unreadNotifications > 0 ? ` (${unreadNotifications})` : ''}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('auth')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#103D6E] rounded-lg hover:bg-[#0B2A4D] transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.login}
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Header */}
      <div className="flex md:hidden h-[52px] px-4 items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-editorial text-base font-bold tracking-tight text-[#0F2744] whitespace-nowrap shrink-0"
        >
          INDUSTRY VIP
        </button>

        {isAuthenticated ? (
          <button
            type="button"
            onClick={() => onNavigate(isAdmin ? 'admin' : 'account')}
            className="min-h-[38px] px-3 text-xs font-semibold text-white bg-[#103D6E] rounded-lg whitespace-nowrap shrink-0"
          >
            {isAdmin ? t.nav.admin : t.nav.account}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('auth')}
            className="min-h-[38px] px-3 text-xs font-semibold text-white bg-[#103D6E] rounded-lg whitespace-nowrap shrink-0"
          >
            {t.nav.login}
          </button>
        )}
      </div>
    </header>
  );
}
