import {
  Activity,
  Bell,
  Cloud,
  Code2,
  Command,
  Cpu,
  Database,
  Globe,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Rocket,
  Search,
  Settings,
  Shield,
  Star,
  X,
} from 'lucide-react';
import type { SavedWorkspaceItem } from '../../lib/preferences';
import type { ThemePreference } from '../../lib/theme';
import type { AuthUser, OrganizationMembership } from '../../types/api';
import { BrandMark } from '../ui/BrandMark';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { ALL_NAV_ITEMS, getInitials, NAV_SECTIONS, type NavTab } from './navigation';

interface MobileTabletHeaderProps {
  user: AuthUser;
  organizations: OrganizationMembership[];
  switchingOrg: boolean;
  activeTab: NavTab;
  activeNotificationCount: number;
  themePreference: ThemePreference;
  getNavItemCount: (id: NavTab) => number | null;
  onOpenMenu: () => void;
  onOpenPalette: () => void;
  onOpenNotifications: () => void;
  onSwitchOrg: (organizationId: string) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenDoc: (docPath: string) => void;
  onChangeTheme: (next: ThemePreference) => void;
}

const TABLET_PRIMARY_TABS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', icon: Cloud },
  { id: 'workers', label: 'Workers', icon: Cpu },
  { id: 'projects', label: 'Projects', icon: Code2 },
  { id: 'resources', label: 'Resources', icon: Database },
  { id: 'deployments', label: 'Deployments', icon: Rocket },
  { id: 'proxy', label: 'Proxy', icon: Globe },
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'security', label: 'Security', icon: Shield },
];

const MOBILE_BOTTOM_TABS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', icon: Cloud },
  { id: 'workers', label: 'Workers', icon: Cpu },
  { id: 'deployments', label: 'Deploy', icon: Rocket },
];

export function MobileTabletHeader({
  user,
  organizations,
  switchingOrg,
  activeTab,
  activeNotificationCount,
  themePreference,
  getNavItemCount,
  onOpenMenu,
  onOpenPalette,
  onOpenNotifications,
  onSwitchOrg,
  onNavigateTab,
  onOpenDoc,
  onChangeTheme,
}: MobileTabletHeaderProps) {
  const userInitials = getInitials(user.fullName || user.email);
  const currentMeta = ALL_NAV_ITEMS.find((item) => item.id === activeTab);
  const activeInTabletPrimary = TABLET_PRIMARY_TABS.some((t) => t.id === activeTab);

  return (
    <header className="lg:hidden sticky top-0 z-30 border-b border-stone-200/90 dark:border-[#35241a] bg-white/94 dark:bg-[#140d09]/94 backdrop-blur-md">
      {/* Row 1: Unified Mobile & Tablet App Header */}
      <div className="h-14 px-3 sm:px-4 md:px-5 flex items-center justify-between gap-2">
        {/* Left: Menu Trigger + Brand + Active Context */}
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/90 dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 hover:border-orange-300 dark:hover:border-orange-400/50 hover:text-orange-700 dark:hover:text-orange-300 transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            className="flex items-center gap-2 min-w-0 text-left"
          >
            <BrandMark size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-sm tracking-tight text-stone-900 dark:text-white whitespace-nowrap">
                  ClareOS
                </span>
                {currentMeta && (
                  <>
                    <span className="hidden xs:inline sm:inline text-stone-300 dark:text-stone-600 text-xs" aria-hidden="true">
                      /
                    </span>
                    <span className="hidden sm:inline text-xs font-medium text-orange-700 dark:text-orange-300 truncate max-w-[160px]">
                      {currentMeta.label}
                    </span>
                  </>
                )}
              </div>
              <div className="sm:hidden text-[11px] font-medium text-orange-700 dark:text-orange-300 truncate leading-tight max-w-[130px]">
                {currentMeta?.label ?? 'Workspace'}
              </div>
            </div>
          </button>
        </div>

        {/* Right: Quick Jump + Org (Tablet) + Docs + Alerts + Theme + Account */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {organizations.length > 1 && (
            <select
              aria-label="Active Organization"
              disabled={switchingOrg}
              value={user.organizationId}
              onChange={(e) => onSwitchOrg(e.target.value)}
              className="hidden md:block max-w-[165px] min-h-[34px] px-2.5 py-1 text-xs rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 truncate"
            >
              {organizations.map((org) => (
                <option key={org.organizationId} value={org.organizationId}>
                  {org.organizationName}
                </option>
              ))}
            </select>
          )}

          {/* Search Icon on small mobile, Quick Jump bar on sm/md */}
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette"
            className="sm:hidden w-9 h-9 inline-flex items-center justify-center rounded-lg border border-orange-200/85 dark:border-orange-500/30 bg-orange-50/70 dark:bg-[#1c130d] text-orange-700 dark:text-orange-300"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette"
            className="hidden sm:inline-flex min-h-[34px] items-center gap-2 px-2.5 py-1 rounded-lg border border-orange-200/85 dark:border-orange-500/30 bg-orange-50/70 dark:bg-[#1c130d] text-xs text-stone-600 dark:text-stone-300 hover:border-orange-300 dark:hover:border-orange-400/55 transition-colors"
          >
            <Search className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
            <span className="hidden md:inline">Quick Jump</span>
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white dark:bg-[#261a13] border border-orange-200/80 dark:border-orange-500/30 font-mono text-[10px] text-stone-500 dark:text-stone-300">
              <Command className="w-2.5 h-2.5" aria-hidden="true" />K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => onOpenDoc('README.md')}
            aria-label="Open documentation"
            className="hidden sm:inline-flex w-9 h-9 items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="relative w-9 h-9 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 transition-colors"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {activeNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shadow-xs">
                {activeNotificationCount > 9 ? '9+' : activeNotificationCount}
              </span>
            )}
          </button>

          <div className="hidden sm:flex">
            <ThemeSwitcher
              preference={themePreference}
              onChange={onChangeTheme}
              variant="compact"
              iconOnly
              showTitle={false}
              className="!w-9 !h-9"
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('security')}
            aria-label={`${user.fullName} security and profile`}
            className="inline-flex items-center gap-2 pl-0.5 pr-0.5 md:pr-2.5 py-0.5 rounded-full border border-orange-200/80 dark:border-orange-500/25 bg-orange-50/60 dark:bg-orange-950/25 hover:border-orange-300 dark:hover:border-orange-400/50 transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white font-semibold text-[11px] inline-flex items-center justify-center shrink-0">
              {userInitials}
            </span>
            <span className="hidden md:inline text-xs font-medium text-stone-800 dark:text-stone-200 max-w-[100px] truncate">
              {user.fullName.split(' ')[0]}
            </span>
          </button>
        </div>
      </div>

      {/* Row 2: Dedicated Tablet Horizontal Navbar (md to <lg) */}
      <nav
        aria-label="Tablet workspace navigation"
        className="hidden md:flex lg:hidden items-center justify-between gap-2 px-4 md:px-5 h-11 border-t border-stone-200/75 dark:border-[#35241a]/85 bg-stone-50/70 dark:bg-[#100a07]/75"
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1 min-w-0 flex-1">
          {TABLET_PRIMARY_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const count = getNavItemCount(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigateTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-gradient-to-r from-orange-50 via-amber-50/85 to-orange-100/70 dark:from-orange-500/20 dark:via-amber-500/12 dark:to-orange-500/15 text-orange-800 dark:text-orange-200 border border-orange-200/85 dark:border-orange-500/35 shadow-nav-glow'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-orange-50/60 dark:hover:bg-orange-500/10 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-orange-600 dark:text-orange-300' : 'text-stone-400 dark:text-stone-500'
                  }`}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
                {count !== null && (
                  <span
                    className={`font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded-md ${
                      active
                        ? 'bg-orange-200/70 dark:bg-orange-500/25 text-orange-800 dark:text-orange-200'
                        : 'bg-stone-200/70 dark:bg-[#261a13] text-stone-500 dark:text-stone-400'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenMenu}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border transition-all ${
            !activeInTabletPrimary
              ? 'bg-gradient-to-r from-orange-50 via-amber-50/85 to-orange-100/70 dark:from-orange-500/20 dark:to-orange-500/15 text-orange-800 dark:text-orange-200 border-orange-200/85 dark:border-orange-500/35 shadow-nav-glow'
              : 'border-stone-200/90 dark:border-[#3d291d] bg-white/90 dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 hover:border-orange-300 dark:hover:border-orange-400/50'
          }`}
        >
          <LayoutGrid className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" aria-hidden="true" />
          <span>{!activeInTabletPrimary && currentMeta ? currentMeta.label : 'All Menu'}</span>
        </button>
      </nav>
    </header>
  );
}

interface MobileBottomNavbarProps {
  activeTab: NavTab;
  mobileMenuOpen: boolean;
  getNavItemCount: (id: NavTab) => number | null;
  onNavigateTab: (tab: NavTab) => void;
  onOpenMenu: () => void;
}

export function MobileBottomNavbar({
  activeTab,
  mobileMenuOpen,
  getNavItemCount,
  onNavigateTab,
  onOpenMenu,
}: MobileBottomNavbarProps) {
  const isPrimaryMobileTab = MOBILE_BOTTOM_TABS.some((t) => t.id === activeTab);

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-stone-200/90 dark:border-[#35241a] bg-white/96 dark:bg-[#140d09]/96 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-popover"
    >
      <div className="grid grid-cols-5 h-16 px-1">
        {MOBILE_BOTTOM_TABS.map((item) => {
          const Icon = item.icon;
          const active = !mobileMenuOpen && activeTab === item.id;
          const count = getNavItemCount(item.id);
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigateTab(item.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl my-1 mx-0.5 transition-colors ${
                active
                  ? 'bg-orange-50/90 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {active && (
                <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-orange-600 dark:bg-orange-400" />
              )}
              <div className="relative">
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                {count !== null && count > 0 && item.id === 'deployments' && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-orange-600 text-white text-[9px] font-mono font-semibold flex items-center justify-center">
                    {count > 9 ? '9+' : count}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-medium leading-tight">{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          aria-expanded={mobileMenuOpen}
          className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl my-1 mx-0.5 transition-colors ${
            mobileMenuOpen || !isPrimaryMobileTab
              ? 'bg-orange-50/90 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
              : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
          }`}
        >
          {(mobileMenuOpen || !isPrimaryMobileTab) && (
            <span className="absolute top-0.5 w-5 h-0.5 rounded-full bg-orange-600 dark:bg-orange-400" />
          )}
          <LayoutGrid className="w-[18px] h-[18px]" aria-hidden="true" />
          <span className="text-[10px] font-medium leading-tight">Menu</span>
        </button>
      </div>
    </nav>
  );
}

interface MobileTabletDrawerProps {
  open: boolean;
  user: AuthUser;
  organizations: OrganizationMembership[];
  switchingOrg: boolean;
  activeTab: NavTab;
  activeDocPath: string;
  favorites: SavedWorkspaceItem[];
  activeNotificationCount: number;
  themePreference: ThemePreference;
  getNavItemCount: (id: NavTab) => number | null;
  onClose: () => void;
  onOpenPalette: () => void;
  onOpenNotifications: () => void;
  onSwitchOrg: (organizationId: string) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenDoc: (docPath: string) => void;
  onChangeTheme: (next: ThemePreference) => void;
  onLogout: () => void;
}

export function MobileTabletDrawer({
  open,
  user,
  organizations,
  switchingOrg,
  activeTab,
  activeDocPath,
  favorites,
  activeNotificationCount,
  themePreference,
  getNavItemCount,
  onClose,
  onOpenPalette,
  onOpenNotifications,
  onSwitchOrg,
  onNavigateTab,
  onOpenDoc,
  onChangeTheme,
  onLogout,
}: MobileTabletDrawerProps) {
  if (!open) return null;
  const userInitials = getInitials(user.fullName || user.email);

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace navigation menu"
    >
      <div className="fixed inset-0 bg-stone-950/65 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative w-[min(21rem,90vw)] md:w-[22rem] bg-white dark:bg-[#140d09] border-r border-stone-200 dark:border-[#35241a] flex flex-col z-10 h-full h-dvh max-h-dvh overflow-hidden shadow-popover">
        {/* Drawer Header */}
        <div className="h-14 px-4 border-b border-stone-200 dark:border-[#35241a] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <BrandMark size="sm" />
            <div>
              <div className="font-bold text-sm text-stone-900 dark:text-white leading-tight">ClareOS</div>
              <div className="text-[10px] text-orange-600 dark:text-orange-400 font-medium leading-tight">
                Cloud Control Plane
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-[#261a13] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Search + Alerts + Org Switcher */}
        <div className="p-3 border-b border-stone-200 dark:border-[#35241a] space-y-2.5 shrink-0 bg-stone-50/60 dark:bg-[#100a07]/60">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPalette();
              }}
              className="flex-1 min-h-[36px] inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border border-orange-200/85 dark:border-orange-500/30 bg-white dark:bg-[#1c130d] text-xs text-stone-700 dark:text-stone-300"
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
                <span className="truncate">Quick Jump...</span>
              </span>
              <span className="font-mono text-[10px] text-stone-400">⌘K</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNotifications();
              }}
              aria-label="Notifications"
              className="relative min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 shrink-0"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {activeNotificationCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center">
                  {activeNotificationCount > 9 ? '9+' : activeNotificationCount}
                </span>
              )}
            </button>
          </div>

          {organizations.length > 1 && (
            <div>
              <label
                htmlFor="drawer-org-switch"
                className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1"
              >
                Active Organization
              </label>
              <select
                id="drawer-org-switch"
                disabled={switchingOrg}
                value={user.organizationId}
                onChange={(e) => {
                  onSwitchOrg(e.target.value);
                  onClose();
                }}
                className="w-full min-h-[36px] px-2.5 py-1 text-xs rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-800 dark:text-stone-200"
              >
                {organizations.map((org) => (
                  <option key={org.organizationId} value={org.organizationId}>
                    {org.organizationName} ({org.role})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Organized Pro Categorized Grid */}
        <nav aria-label="All workspace sections" className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar p-3 space-y-4">
          {favorites.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
                <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Pinned</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {favorites.slice(0, 6).map((fav) => {
                  const active = fav.docPath
                    ? activeTab === 'docs' && activeDocPath === fav.docPath
                    : activeTab === fav.targetTab;
                  return (
                    <button
                      key={fav.id}
                      type="button"
                      onClick={() => {
                        if (fav.docPath) onOpenDoc(fav.docPath);
                        else onNavigateTab(fav.targetTab as NavTab);
                        onClose();
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-orange-50 dark:bg-orange-500/20 text-orange-800 dark:text-orange-200 border-orange-200 dark:border-orange-500/35'
                          : 'bg-stone-50 dark:bg-[#1a120d] text-stone-700 dark:text-stone-300 border-stone-200/80 dark:border-[#35241a]'
                      }`}
                    >
                      {fav.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {NAV_SECTIONS.map((section) => {
            const SectionIcon = section.icon;
            const useTwoCol = section.items.length > 1;
            return (
              <div key={section.id} className="space-y-1.5">
                <div className="px-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  <SectionIcon className={`w-3 h-3 shrink-0 ${section.accentClass}`} aria-hidden="true" />
                  <span>{section.title}</span>
                </div>
                <div className={useTwoCol ? 'grid grid-cols-2 gap-1.5' : 'grid grid-cols-1 gap-1.5'}>
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const count = getNavItemCount(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        onClick={() => {
                          onNavigateTab(item.id);
                          onClose();
                        }}
                        className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs font-medium border text-left transition-all ${
                          active
                            ? 'bg-gradient-to-r from-orange-50 via-amber-50/85 to-orange-100/70 dark:from-orange-500/20 dark:via-amber-500/12 dark:to-orange-500/15 text-orange-800 dark:text-orange-200 border-orange-200/90 dark:border-orange-500/35 shadow-nav-glow'
                            : 'bg-stone-50/75 dark:bg-[#1a120d]/85 text-stone-700 dark:text-stone-300 border-stone-200/70 dark:border-[#35241a] hover:border-orange-300/80 dark:hover:border-orange-500/35'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-orange-600 dark:text-orange-300' : section.accentClass
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {count !== null && (
                          <span
                            className={`font-mono tabular-nums text-[10px] shrink-0 ${
                              active ? 'text-orange-700 dark:text-orange-300' : 'text-stone-400 dark:text-stone-500'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Drawer Footer */}
        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-stone-200 dark:border-[#35241a] text-xs space-y-2.5 shrink-0 bg-white dark:bg-[#140d09]">
          <ThemeSwitcher preference={themePreference} onChange={onChangeTheme} variant="segmented" fullWidth />

          <div className="p-2 rounded-xl border border-orange-200/75 dark:border-orange-500/25 bg-orange-50/55 dark:bg-orange-950/20 space-y-2">
            <button
              type="button"
              onClick={() => {
                onNavigateTab('security');
                onClose();
              }}
              className="w-full flex items-center gap-2.5 text-left"
            >
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white font-semibold text-xs flex items-center justify-center shrink-0">
                {userInitials}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-stone-900 dark:text-white truncate">{user.fullName}</div>
                <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  {user.organizationName} · {user.role}
                </div>
              </div>
            </button>
            <div className="flex items-center gap-1.5 pt-1 border-t border-orange-200/60 dark:border-orange-500/20">
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('security');
                  onClose();
                }}
                className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-[11px] font-medium text-stone-600 dark:text-stone-300"
              >
                <Shield className="w-3 h-3 text-rose-500 shrink-0" aria-hidden="true" />
                <span>Security</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('settings');
                  onClose();
                }}
                className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-[11px] font-medium text-stone-600 dark:text-stone-300"
              >
                <Settings className="w-3 h-3 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign Out"
                className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-md border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
