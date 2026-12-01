import {
  Bell,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Cloud,
  Command,
  Cpu,
  HelpCircle,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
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
import { BrandMark, BrandWordmark } from '../ui/BrandMark';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { ALL_NAV_ITEMS, getInitials, NAV_SECTIONS, type NavTab } from './navigation';

interface MobileTabletHeaderProps {
  user: AuthUser;
  organizations: OrganizationMembership[];
  switchingOrg: boolean;
  activeTab: NavTab;
  activeNotificationCount: number;
  themePreference: ThemePreference;
  tabletRailCollapsed: boolean;
  onToggleTabletRail: () => void;
  onOpenMenu: () => void;
  onOpenPalette: () => void;
  onOpenNotifications: () => void;
  onSwitchOrg: (organizationId: string) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenDoc: (docPath: string) => void;
  onChangeTheme: (next: ThemePreference) => void;
}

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
  tabletRailCollapsed,
  onToggleTabletRail,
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

  return (
    <header className="lg:hidden sticky top-0 z-30 border-b border-stone-200/85 dark:border-[#35241a] bg-white/92 dark:bg-[#140d09]/92 backdrop-blur-md">
      <div className="h-[52px] md:h-14 px-2.5 sm:px-4 md:px-5 flex items-center justify-between gap-2">
        {/* Left: Sidebar Trigger + Brand + Active Context */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open workspace sidebar menu"
            className="w-10 h-10 md:w-9 md:h-9 inline-flex items-center justify-center rounded-xl border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 hover:border-orange-300 dark:hover:border-orange-400/50 hover:text-orange-700 dark:hover:text-orange-300 transition-colors shrink-0"
          >
            <Menu className="w-4 h-4" aria-hidden="true" />
          </button>

          {/* Tablet-only collapsible rail toggle */}
          <button
            type="button"
            onClick={onToggleTabletRail}
            aria-label={tabletRailCollapsed ? 'Show tablet sidebar rail' : 'Collapse tablet sidebar rail'}
            title={tabletRailCollapsed ? 'Show sidebar rail' : 'Collapse sidebar rail'}
            className="hidden md:inline-flex w-9 h-9 items-center justify-center rounded-xl border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:border-orange-300 dark:hover:border-orange-400/50 hover:text-orange-700 dark:hover:text-orange-300 transition-colors shrink-0"
          >
            {tabletRailCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('overview')}
            aria-label="ClareOS Overview"
            className="flex items-center gap-2 min-w-0 text-left py-1"
          >
            <BrandWordmark size="mobile-header" />
            {currentMeta && (
              <div className="hidden sm:flex items-center gap-1.5 min-w-0">
                <span className="text-stone-300 dark:text-stone-600 text-xs" aria-hidden="true">
                  /
                </span>
                <span className="text-xs font-semibold text-orange-700 dark:text-orange-300 truncate max-w-[160px] md:max-w-[210px]">
                  {currentMeta.label}
                </span>
              </div>
            )}
          </button>
        </div>

        {/* Right: Org Switcher (Tablet) + Search + Docs + Alerts + Theme + Account */}
        <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
          {organizations.length > 1 && (
            <select
              aria-label="Active Organization"
              disabled={switchingOrg}
              value={user.organizationId}
              onChange={(e) => onSwitchOrg(e.target.value)}
              className="hidden md:block max-w-[160px] min-h-[36px] px-2.5 py-1 text-xs rounded-xl border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 truncate"
            >
              {organizations.map((org) => (
                <option key={org.organizationId} value={org.organizationId}>
                  {org.organizationName}
                </option>
              ))}
            </select>
          )}

          {/* Compact Search trigger on mobile, Quick Jump bar on tablet */}
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette"
            className="md:hidden w-10 h-10 inline-flex items-center justify-center rounded-xl border border-orange-200/85 dark:border-orange-500/30 bg-orange-50/70 dark:bg-[#1c130d] text-orange-700 dark:text-orange-300"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Open Command Palette"
            className="hidden md:inline-flex min-h-[36px] items-center gap-2 px-2.5 py-1 rounded-xl border border-orange-200/85 dark:border-orange-500/30 bg-orange-50/70 dark:bg-[#1c130d] text-xs text-stone-600 dark:text-stone-300 hover:border-orange-300 dark:hover:border-orange-400/55 transition-colors"
          >
            <Search className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
            <span>Quick Jump</span>
            <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white dark:bg-[#261a13] border border-orange-200/80 dark:border-orange-500/30 font-mono text-[10px] text-stone-500 dark:text-stone-300">
              <Command className="w-2.5 h-2.5" aria-hidden="true" />K
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => onOpenDoc('README.md')}
            aria-label="Open documentation"
            className="hidden md:inline-flex w-9 h-9 items-center justify-center rounded-xl border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 transition-colors"
          >
            <HelpCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Notifications"
            className="relative w-10 h-10 md:w-9 md:h-9 inline-flex items-center justify-center rounded-xl border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 transition-colors"
          >
            <Bell className="w-4 h-4" aria-hidden="true" />
            {activeNotificationCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shadow-xs">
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
              className="!w-9 !h-9 !rounded-xl"
            />
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('security')}
            aria-label={`${user.fullName} security and profile`}
            className="hidden sm:inline-flex items-center gap-2 pl-0.5 pr-0.5 md:pr-2.5 py-0.5 rounded-full border border-orange-200/80 dark:border-orange-500/25 bg-orange-50/60 dark:bg-orange-950/25 hover:border-orange-300 dark:hover:border-orange-400/50 transition-colors"
          >
            <span className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white font-semibold text-[11px] inline-flex items-center justify-center shrink-0">
              {userInitials}
            </span>
            <span className="hidden md:inline text-xs font-medium text-stone-800 dark:text-stone-200 max-w-[96px] truncate">
              {user.fullName.split(' ')[0]}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

interface TabletSidebarRailProps {
  user: AuthUser;
  activeTab: NavTab;
  activeNotificationCount: number;
  themePreference: ThemePreference;
  collapsed: boolean;
  onExpandMenu: () => void;
  onCollapseRail: () => void;
  onOpenPalette: () => void;
  onOpenNotifications: () => void;
  onNavigateTab: (tab: NavTab) => void;
  onChangeTheme: (next: ThemePreference) => void;
  onLogout: () => void;
}

export function TabletSidebarRail({
  user,
  activeTab,
  activeNotificationCount,
  themePreference,
  collapsed,
  onExpandMenu,
  onCollapseRail,
  onOpenPalette,
  onOpenNotifications,
  onNavigateTab,
  onChangeTheme,
  onLogout,
}: TabletSidebarRailProps) {
  if (collapsed) return null;
  const userInitials = getInitials(user.fullName || user.email);

  return (
    <aside
      aria-label="Tablet collapsible sidebar"
      className="hidden md:flex lg:hidden flex-col shrink-0 w-[68px] border-r border-stone-200/90 dark:border-[#35241a] bg-white/95 dark:bg-[#140d09]/95 backdrop-blur-md sticky top-0 h-screen h-dvh max-h-dvh overflow-hidden z-20"
    >
      {/* Top: Brand Mark + Expand Full Menu */}
      <div className="h-14 border-b border-stone-200/85 dark:border-[#35241a] flex items-center justify-center shrink-0">
        <button
          type="button"
          onClick={() => onNavigateTab('overview')}
          aria-label="ClareOS Overview"
          className="w-10 h-10 inline-flex items-center justify-center rounded-xl hover:bg-orange-50/70 dark:hover:bg-orange-500/10 transition-colors"
        >
          <BrandMark size="sm" />
        </button>
      </div>

      {/* Expand / Quick Tools */}
      <div className="px-2 py-2 border-b border-stone-200/80 dark:border-[#35241a] flex flex-col items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onExpandMenu}
          aria-label="Expand collapsible sidebar menu"
          title="Expand sidebar menu"
          className="w-11 h-9 inline-flex items-center justify-center rounded-xl border border-orange-200/85 dark:border-orange-500/30 bg-orange-50/75 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 hover:bg-orange-100/90 dark:hover:bg-orange-500/25 transition-colors"
        >
          <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Quick Jump"
          title="Quick Jump"
          className="w-11 h-9 inline-flex items-center justify-center rounded-xl border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:border-orange-300 dark:hover:border-orange-400/50 transition-colors"
        >
          <Search className="w-4 h-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />
        </button>
      </div>

      {/* Grouped Icon Navigation */}
      <nav
        aria-label="Tablet workspace rail navigation"
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-2 py-2 space-y-1.5"
      >
        {NAV_SECTIONS.map((section, sectionIdx) => (
          <div key={section.id} className="space-y-1">
            {sectionIdx > 0 && <div className="h-px w-7 mx-auto bg-stone-200/85 dark:bg-[#35241a] my-1.5" />}
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => onNavigateTab(item.id)}
                  className={`w-full h-9 inline-flex items-center justify-center rounded-xl transition-all ${
                    active
                      ? 'bg-gradient-to-r from-orange-50 via-amber-50/90 to-orange-100/75 dark:from-orange-500/25 dark:via-amber-500/15 dark:to-orange-500/20 text-orange-700 dark:text-orange-200 border border-orange-200/90 dark:border-orange-500/40 shadow-nav-glow'
                      : 'text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/12 hover:text-stone-900 dark:hover:text-white'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-orange-600 dark:text-orange-300' : section.accentClass
                    }`}
                    aria-hidden="true"
                  />
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom: Alerts, Collapse Rail, Theme & Profile */}
      <div className="px-2 py-2 border-t border-stone-200/85 dark:border-[#35241a] flex flex-col items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="Notifications"
          title="Notifications"
          className="relative w-11 h-8 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-[#261a13] transition-colors"
        >
          <Bell className="w-3.5 h-3.5" aria-hidden="true" />
          {activeNotificationCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-0.5 rounded-full bg-rose-600 text-white text-[9px] font-mono font-semibold tabular-nums flex items-center justify-center">
              {activeNotificationCount > 9 ? '9+' : activeNotificationCount}
            </span>
          )}
        </button>

        <div className="grid grid-cols-2 gap-1 w-full">
          <ThemeSwitcher
            preference={themePreference}
            onChange={onChangeTheme}
            variant="compact"
            iconOnly
            showTitle={false}
            className="!w-full !h-7"
          />
          <button
            type="button"
            onClick={onCollapseRail}
            aria-label="Hide tablet sidebar rail"
            title="Hide sidebar rail"
            className="w-full h-7 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-white transition-colors"
          >
            <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-1 w-full pt-1.5 border-t border-stone-200/75 dark:border-[#35241a]">
          <button
            type="button"
            onClick={() => onNavigateTab('security')}
            aria-label="Security and account profile"
            title={`${user.fullName} · Security`}
            className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white font-semibold text-[10px] inline-flex items-center justify-center shrink-0"
          >
            {userInitials}
          </button>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Sign Out"
            title="Sign Out"
            className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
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
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-stone-200/90 dark:border-[#35241a] bg-white/94 dark:bg-[#140d09]/94 backdrop-blur-md pb-[env(safe-area-inset-bottom)] shadow-popover"
    >
      <div className="grid grid-cols-5 h-12 px-1">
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
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl my-0.5 mx-0.5 transition-colors ${
                active
                  ? 'bg-orange-50/90 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {active && (
                <span className="absolute top-0 w-5 h-0.5 rounded-full bg-orange-600 dark:bg-orange-400" />
              )}
              <div className="relative">
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                {count !== null && count > 0 && item.id === 'deployments' && (
                  <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full bg-orange-600 text-white text-[9px] font-mono font-semibold flex items-center justify-center">
                    {count > 9 ? '9+' : count}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenMenu}
          aria-expanded={mobileMenuOpen}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl my-0.5 mx-0.5 transition-colors ${
            mobileMenuOpen || !isPrimaryMobileTab
              ? 'bg-orange-50/90 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300'
              : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
          }`}
        >
          {(mobileMenuOpen || !isPrimaryMobileTab) && (
            <span className="absolute top-0 w-5 h-0.5 rounded-full bg-orange-600 dark:bg-orange-400" />
          )}
          <LayoutGrid className="w-[18px] h-[18px]" aria-hidden="true" />
          <span className="text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap">Menu</span>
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
  collapsedSections: Record<string, boolean>;
  activeNotificationCount: number;
  themePreference: ThemePreference;
  getNavItemCount: (id: NavTab) => number | null;
  onClose: () => void;
  onOpenPalette: () => void;
  onOpenNotifications: () => void;
  onSwitchOrg: (organizationId: string) => void;
  onToggleSection: (sectionId: string) => void;
  onSetAllSectionsCollapsed?: (collapsed: boolean) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenDoc: (docPath: string) => void;
  onToggleFavorite?: (entry: Omit<SavedWorkspaceItem, 'timestamp'>) => void;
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
  collapsedSections,
  activeNotificationCount,
  themePreference,
  getNavItemCount,
  onClose,
  onOpenPalette,
  onOpenNotifications,
  onSwitchOrg,
  onToggleSection,
  onSetAllSectionsCollapsed,
  onNavigateTab,
  onOpenDoc,
  onToggleFavorite,
  onChangeTheme,
  onLogout,
}: MobileTabletDrawerProps) {
  if (!open) return null;
  const userInitials = getInitials(user.fullName || user.email);
  const allCollapsed = NAV_SECTIONS.every((section) => Boolean(collapsedSections[section.id]));

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex"
      role="dialog"
      aria-modal="true"
      aria-label="Workspace navigation menu"
    >
      <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative w-[min(21.5rem,88vw)] md:w-[21rem] bg-white dark:bg-[#140d09] border-r border-stone-200 dark:border-[#35241a] flex flex-col z-10 h-full h-dvh max-h-dvh overflow-hidden shadow-popover">
        {/* Drawer Header — Centered Upscaled Light & Dark Logo */}
        <div className="relative h-16 px-12 border-b border-stone-200/90 dark:border-[#35241a] flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={() => {
              onNavigateTab('overview');
              onClose();
            }}
            aria-label="ClareOS Overview"
            className="flex items-center justify-center min-w-0"
          >
            <BrandWordmark size="mobile-drawer" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 w-10 h-10 inline-flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#261a13] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Drawer Search + Alerts + Org Switcher */}
        <div className="p-3 border-b border-stone-200/85 dark:border-[#35241a] space-y-2.5 shrink-0 bg-stone-50/70 dark:bg-[#100a07]/70">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPalette();
              }}
              className="flex-1 min-h-[40px] inline-flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl border border-orange-200/85 dark:border-orange-500/30 bg-white dark:bg-[#1c130d] text-xs text-stone-700 dark:text-stone-300"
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
              className="relative min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 shrink-0"
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
              {activeNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center">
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
                className="w-full min-h-[38px] px-2.5 py-1 text-xs rounded-xl border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-800 dark:text-stone-200"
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

        {/* Collapsible Accordion Sidebar Navigation */}
        <nav aria-label="All workspace sections" className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar p-3 space-y-3">
          {favorites.length > 0 && (
            <div className="space-y-1.5 pb-2.5 border-b border-stone-200/80 dark:border-[#35241a]">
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
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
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

          {/* Menu Header + Expand/Collapse All */}
          <div className="px-1 flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Workspace Menu
            </span>
            {onSetAllSectionsCollapsed && (
              <button
                type="button"
                onClick={() => onSetAllSectionsCollapsed(!allCollapsed)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:bg-orange-50/80 dark:hover:bg-orange-500/15 hover:text-orange-700 dark:hover:text-orange-300 transition-colors"
              >
                {allCollapsed ? (
                  <>
                    <ChevronsUpDown className="w-3 h-3" aria-hidden="true" />
                    <span>Expand all</span>
                  </>
                ) : (
                  <>
                    <ChevronsDownUp className="w-3 h-3" aria-hidden="true" />
                    <span>Collapse all</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="space-y-2">
            {NAV_SECTIONS.map((section) => {
              const SectionIcon = section.icon;
              const collapsed = Boolean(collapsedSections[section.id]);
              const containsActiveTab = section.items.some((item) => item.id === activeTab);

              return (
                <div
                  key={section.id}
                  className={`rounded-xl border transition-colors ${
                    containsActiveTab
                      ? 'border-orange-200/80 dark:border-orange-500/25 bg-orange-50/25 dark:bg-[#19110c]'
                      : 'border-stone-200/80 dark:border-[#35241a] bg-stone-50/45 dark:bg-[#120c09]/70'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={!collapsed}
                    onClick={() => onToggleSection(section.id)}
                    className="w-full min-h-[42px] px-3 py-2 flex items-center justify-between gap-2 text-left rounded-xl hover:bg-orange-50/50 dark:hover:bg-orange-500/10 transition-colors"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <SectionIcon className={`w-3.5 h-3.5 shrink-0 ${section.accentClass}`} aria-hidden="true" />
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-700 dark:text-stone-200 truncate">
                        {section.title}
                      </span>
                      {collapsed && containsActiveTab && (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-orange-600 dark:bg-orange-400 shrink-0"
                          aria-label="Contains active page"
                        />
                      )}
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 text-stone-400 dark:text-stone-500">
                      <span className="font-mono tabular-nums text-[10px]">{section.items.length}</span>
                      {collapsed ? (
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {!collapsed && (
                    <div className="px-1.5 pb-1.5 pt-0.5 space-y-1 border-t border-stone-200/60 dark:border-[#2e1f16]">
                      {section.items.map((item) => {
                        const Icon = item.icon;
                        const active = activeTab === item.id;
                        const count = getNavItemCount(item.id);
                        const favId = `page:${item.id}`;
                        const pinned = favorites.some((f) => f.id === favId);

                        return (
                          <div key={item.id} className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-current={active ? 'page' : undefined}
                              onClick={() => {
                                onNavigateTab(item.id);
                                onClose();
                              }}
                              className={`flex-1 min-w-0 min-h-[42px] flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-all ${
                                active
                                  ? 'bg-gradient-to-r from-orange-50 via-amber-50/90 to-orange-100/75 dark:from-orange-500/20 dark:via-amber-500/12 dark:to-orange-500/15 text-orange-800 dark:text-orange-200 border border-orange-200/90 dark:border-orange-500/35 shadow-nav-glow'
                                  : 'text-stone-700 dark:text-stone-300 hover:bg-white dark:hover:bg-[#1c130d]'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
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
                                  className={`font-mono tabular-nums text-[11px] shrink-0 ${
                                    active ? 'text-orange-700 dark:text-orange-300' : 'text-stone-400 dark:text-stone-500'
                                  }`}
                                >
                                  {count}
                                </span>
                              )}
                            </button>

                            {onToggleFavorite && item.id !== 'overview' && (
                              <button
                                type="button"
                                aria-label={pinned ? `Unpin ${item.label}` : `Pin ${item.label}`}
                                onClick={() =>
                                  onToggleFavorite({
                                    id: favId,
                                    kind: 'page',
                                    label: item.label,
                                    targetTab: item.id,
                                  })
                                }
                                className={`w-9 h-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0 ${
                                  pinned
                                    ? 'text-orange-500 bg-orange-50/80 dark:bg-orange-500/15'
                                    : 'text-stone-400 hover:text-orange-500 hover:bg-stone-100 dark:hover:bg-[#1e1510]'
                                }`}
                              >
                                <Star className={`w-3.5 h-3.5 ${pinned ? 'fill-current' : ''}`} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </nav>

        {/* Drawer Footer */}
        <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-stone-200 dark:border-[#35241a] text-xs space-y-2.5 shrink-0 bg-white dark:bg-[#140d09]">
          <ThemeSwitcher preference={themePreference} onChange={onChangeTheme} variant="segmented" fullWidth />

          <div className="p-2.5 rounded-xl border border-orange-200/75 dark:border-orange-500/25 bg-orange-50/55 dark:bg-orange-950/20 space-y-2">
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
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-[11px] font-medium text-stone-600 dark:text-stone-300"
              >
                <Shield className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />
                <span>Security</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onNavigateTab('settings');
                  onClose();
                }}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-[11px] font-medium text-stone-600 dark:text-stone-300"
              >
                <Settings className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Sign Out"
                className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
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
