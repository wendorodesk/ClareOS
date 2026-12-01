import {
  Bell,
  ChevronDown,
  ChevronRight,
  Command,
  HelpCircle,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  Star,
  X,
} from 'lucide-react';
import type { SavedWorkspaceItem, SidebarMode } from '../../lib/preferences';
import type { ThemePreference } from '../../lib/theme';
import type { AuthUser, OrganizationMembership } from '../../types/api';
import { BrandMark, BrandWordmark } from '../ui/BrandMark';
import { ThemeSwitcher } from '../ui/ThemeSwitcher';
import { MobileTabletDrawer, TabletSidebarRail } from './MobileTabletNav';
import { getInitials, NAV_SECTIONS, type NavTab } from './navigation';

interface SidebarNavItemsProps {
  activeTab: NavTab;
  activeDocPath: string;
  compactRail: boolean;
  favorites: SavedWorkspaceItem[];
  collapsedSections: Record<string, boolean>;
  getNavItemCount: (id: NavTab) => number | null;
  onToggleSection: (sectionId: string) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenDoc: (docPath: string) => void;
  onToggleFavorite: (entry: Omit<SavedWorkspaceItem, 'timestamp'>) => void;
}

function SidebarNavItems({
  activeTab,
  activeDocPath,
  compactRail,
  favorites,
  collapsedSections,
  getNavItemCount,
  onToggleSection,
  onNavigateTab,
  onOpenDoc,
  onToggleFavorite,
}: SidebarNavItemsProps) {
  return (
    <nav
      aria-label="Workspace navigation"
      className={`flex-1 min-h-[140px] overflow-y-auto overscroll-contain no-scrollbar ${
        compactRail
          ? 'px-2 py-1.5 space-y-1 [@media(max-height:640px)]:py-1'
          : 'p-2.5 space-y-2.5 [@media(max-height:640px)]:py-1.5 [@media(max-height:640px)]:space-y-1.5'
      }`}
    >
      {!compactRail && favorites.length > 0 && (
        <div className="space-y-1 pb-2 border-b border-stone-200/80 dark:border-[#35241a]">
          <div className="px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-orange-600 dark:text-orange-400">
            <Star className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Pinned</span>
          </div>
          <div className="space-y-0.5">
            {favorites.slice(0, 5).map((fav) => {
              const active = fav.docPath
                ? activeTab === 'docs' && activeDocPath === fav.docPath
                : activeTab === fav.targetTab;
              return (
                <div key={fav.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (fav.docPath) onOpenDoc(fav.docPath);
                      else onNavigateTab(fav.targetTab as NavTab);
                    }}
                    className={`flex-1 min-w-0 text-left px-2.5 py-1.5 rounded-lg text-xs font-medium truncate transition-all ${
                      active
                        ? 'bg-gradient-to-r from-orange-50 via-amber-50/85 to-orange-100/70 dark:from-orange-500/20 dark:via-amber-500/12 dark:to-orange-500/15 text-orange-800 dark:text-orange-200 border border-orange-200/85 dark:border-orange-500/35 shadow-nav-glow'
                        : 'text-stone-600 dark:text-stone-300 hover:bg-orange-50/60 dark:hover:bg-orange-500/10'
                    }`}
                  >
                    {fav.label}
                  </button>
                  <button
                    type="button"
                    aria-label={`Unpin ${fav.label}`}
                    onClick={() => onToggleFavorite(fav)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-stone-400 hover:text-orange-500 transition-opacity shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {NAV_SECTIONS.map((section, sectionIndex) => {
        const collapsed = !compactRail && Boolean(collapsedSections[section.id]);
        const SectionIcon = section.icon;
        return (
          <div key={section.id} className={compactRail ? 'space-y-0.5' : 'space-y-1'}>
            {!compactRail ? (
              <button
                type="button"
                aria-expanded={!collapsed}
                onClick={() => onToggleSection(section.id)}
                className="w-full flex items-center justify-between px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition-colors"
              >
                <span className="flex items-center gap-1.5 truncate">
                  <SectionIcon className={`w-3 h-3 shrink-0 ${section.accentClass}`} aria-hidden="true" />
                  <span className="truncate">{section.title}</span>
                </span>
                {collapsed ? (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            ) : (
              sectionIndex > 0 && (
                <div className="h-px w-6 mx-auto bg-stone-200/85 dark:bg-[#35241a] my-1" />
              )
            )}

            {!collapsed && (
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const count = getNavItemCount(item.id);
                  const favId = `page:${item.id}`;
                  const pinned = favorites.some((f) => f.id === favId);

                  return (
                    <div
                      key={item.id}
                      className={`group flex items-center ${compactRail ? 'justify-center' : 'gap-0.5'}`}
                    >
                      <button
                        type="button"
                        aria-current={active ? 'page' : undefined}
                        aria-label={compactRail ? item.label : undefined}
                        onClick={() => onNavigateTab(item.id)}
                        className={`flex items-center rounded-lg text-xs font-medium transition-all whitespace-nowrap ${
                          compactRail
                            ? 'w-10 h-7 justify-center px-0'
                            : 'flex-1 min-w-0 justify-between gap-2 px-2.5 py-1.5'
                        } ${
                          active
                            ? 'bg-gradient-to-r from-orange-50 via-amber-50/85 to-orange-100/70 dark:from-orange-500/20 dark:via-amber-500/12 dark:to-orange-500/15 text-orange-800 dark:text-orange-200 border border-orange-200/85 dark:border-orange-500/35 shadow-nav-glow'
                            : 'text-stone-600 dark:text-stone-300 hover:bg-orange-50/65 dark:hover:bg-orange-500/10 hover:text-stone-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-orange-600 dark:text-orange-300' : section.accentClass
                            }`}
                            aria-hidden="true"
                          />
                          {!compactRail && <span className="truncate">{item.label}</span>}
                        </span>
                        {!compactRail && count !== null && (
                          <span
                            className={`font-mono tabular-nums text-[11px] shrink-0 ${
                              active ? 'text-orange-700 dark:text-orange-300' : 'text-stone-400 dark:text-stone-500'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                      {!compactRail && item.id !== 'overview' && (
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
                          className={`p-1 rounded transition-opacity shrink-0 ${
                            pinned
                              ? 'opacity-100 text-orange-500'
                              : 'opacity-0 group-hover:opacity-100 text-stone-400 hover:text-orange-500'
                          }`}
                        >
                          <Star className={`w-3 h-3 ${pinned ? 'fill-current' : ''}`} />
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
    </nav>
  );
}

interface WorkspaceSidebarProps {
  user: AuthUser;
  organizations: OrganizationMembership[];
  switchingOrg: boolean;
  sidebarMode: SidebarMode;
  mobileMenuOpen: boolean;
  tabletRailCollapsed: boolean;
  activeTab: NavTab;
  activeDocPath: string;
  favorites: SavedWorkspaceItem[];
  collapsedSections: Record<string, boolean>;
  activeNotificationCount: number;
  themePreference: ThemePreference;
  getNavItemCount: (id: NavTab) => number | null;
  onUpdateSidebarMode: (next: SidebarMode) => void;
  onOpenMobileMenu: () => void;
  onCloseMobileMenu: () => void;
  onToggleTabletRail: () => void;
  onOpenPalette: () => void;
  onOpenNotifications: () => void;
  onSwitchOrg: (organizationId: string) => void;
  onToggleSection: (sectionId: string) => void;
  onSetAllSectionsCollapsed: (collapsed: boolean) => void;
  onNavigateTab: (tab: NavTab) => void;
  onOpenDoc: (docPath: string) => void;
  onToggleFavorite: (entry: Omit<SavedWorkspaceItem, 'timestamp'>) => void;
  onChangeTheme: (next: ThemePreference) => void;
  onLogout: () => void;
}

export function WorkspaceSidebar({
  user,
  organizations,
  switchingOrg,
  sidebarMode,
  mobileMenuOpen,
  tabletRailCollapsed,
  activeTab,
  activeDocPath,
  favorites,
  collapsedSections,
  activeNotificationCount,
  themePreference,
  getNavItemCount,
  onUpdateSidebarMode,
  onOpenMobileMenu,
  onCloseMobileMenu,
  onToggleTabletRail,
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
}: WorkspaceSidebarProps) {
  const isSidebarCollapsed = sidebarMode === 'collapsed';
  const isSidebarHidden = sidebarMode === 'hidden';
  const userInitials = getInitials(user.fullName || user.email);

  return (
    <>
      {!isSidebarHidden && (
        <aside
          aria-label="Primary sidebar"
          className={`hidden lg:flex lg:flex-col lg:shrink-0 border-r border-stone-200/90 dark:border-[#35241a] bg-white/95 dark:bg-[#140d09]/95 backdrop-blur-md sticky top-0 h-screen h-dvh max-h-dvh overflow-y-auto no-scrollbar transition-[width] duration-200 ${
            isSidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-64'
          }`}
        >
          <div
            className={`relative h-16 [@media(max-height:640px)]:h-14 border-b border-stone-200/90 dark:border-[#35241a] flex items-center shrink-0 ${
              isSidebarCollapsed ? 'justify-center px-2' : 'justify-center px-10'
            }`}
          >
            <button
              type="button"
              onClick={() => onNavigateTab('overview')}
              aria-label="ClareOS Overview"
              className="flex items-center justify-center min-w-0"
            >
              {isSidebarCollapsed ? <BrandMark size="sm" /> : <BrandWordmark size="sidebar" />}
            </button>

            {!isSidebarCollapsed && (
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateSidebarMode('collapsed')}
                  aria-label="Collapse sidebar to icons"
                  className="p-1 rounded-md text-stone-400 hover:text-stone-700 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#261a13] transition-colors"
                >
                  <PanelLeftClose className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSidebarMode('hidden')}
                  aria-label="Hide sidebar"
                  className="p-1 rounded-md text-stone-400 hover:text-stone-700 dark:hover:text-white hover:bg-stone-100 dark:hover:bg-[#261a13] transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {isSidebarCollapsed ? (
            <div className="px-2 py-2 [@media(max-height:640px)]:py-1.5 border-b border-stone-200/80 dark:border-[#35241a] flex flex-col items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenPalette}
                aria-label="Open Command Palette"
                className="w-10 h-8 inline-flex items-center justify-center rounded-lg border border-orange-200/80 dark:border-orange-500/30 bg-orange-50/65 dark:bg-[#1c130d] text-stone-600 dark:text-stone-300 hover:text-orange-900 dark:hover:text-orange-100 hover:border-orange-300 dark:hover:border-orange-400/55 transition-colors"
              >
                <Search className="w-4 h-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onOpenNotifications}
                aria-label="Notifications"
                className="relative w-10 h-8 inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/60 dark:hover:bg-[#261a13] transition-colors"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                {activeNotificationCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shadow-xs">
                    {activeNotificationCount > 9 ? '9+' : activeNotificationCount}
                  </span>
                )}
              </button>
            </div>
          ) : (
            <div className="p-2.5 [@media(max-height:640px)]:py-1.5 border-b border-stone-200/80 dark:border-[#35241a] space-y-2 [@media(max-height:640px)]:space-y-1.5 shrink-0">
              <button
                type="button"
                onClick={onOpenPalette}
                className="w-full min-h-[34px] inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-orange-200/80 dark:border-orange-500/30 bg-orange-50/65 dark:bg-[#1c130d] text-xs text-stone-600 dark:text-stone-300 hover:text-orange-900 dark:hover:text-orange-100 hover:border-orange-300 dark:hover:border-orange-400/55 transition-colors"
                aria-label="Open Command Palette"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Search className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">Quick Jump...</span>
                </span>
                <kbd className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white dark:bg-[#261a13] border border-orange-200/80 dark:border-orange-500/30 font-mono text-[10px] text-stone-500 dark:text-stone-300 shrink-0">
                  <Command className="w-2.5 h-2.5" aria-hidden="true" />K
                </kbd>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  aria-label="Notifications"
                  className="flex-1 min-h-[34px] inline-flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Bell className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">Alerts</span>
                  </span>
                  {activeNotificationCount > 0 ? (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-mono font-semibold tabular-nums flex items-center justify-center shrink-0">
                      {activeNotificationCount > 9 ? '9+' : activeNotificationCount}
                    </span>
                  ) : (
                    <span className="text-[11px] font-mono tabular-nums text-stone-400 dark:text-stone-500">0</span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onOpenDoc('README.md')}
                  aria-label="Open documentation"
                  className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-600 dark:text-stone-300 hover:bg-orange-50/70 dark:hover:bg-orange-500/15 transition-colors shrink-0"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                </button>
              </div>

              {organizations.length > 1 && (
                <div>
                  <label
                    htmlFor="sidebar-org-switch"
                    className="block text-[10px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-1 px-0.5"
                  >
                    Active Organization
                  </label>
                  <select
                    id="sidebar-org-switch"
                    aria-label="Active Organization"
                    disabled={switchingOrg}
                    value={user.organizationId}
                    onChange={(e) => onSwitchOrg(e.target.value)}
                    className="w-full min-h-[34px] px-2.5 py-1 text-xs rounded-lg border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-stone-700 dark:text-stone-200 truncate"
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
          )}

          <SidebarNavItems
            activeTab={activeTab}
            activeDocPath={activeDocPath}
            compactRail={isSidebarCollapsed}
            favorites={favorites}
            collapsedSections={collapsedSections}
            getNavItemCount={getNavItemCount}
            onToggleSection={onToggleSection}
            onNavigateTab={onNavigateTab}
            onOpenDoc={onOpenDoc}
            onToggleFavorite={onToggleFavorite}
          />

          <div
            className={`border-t border-stone-200/90 dark:border-[#35241a] text-xs shrink-0 mt-auto ${
              isSidebarCollapsed
                ? 'px-2 py-2 [@media(max-height:640px)]:py-1.5'
                : 'p-2.5 space-y-2 [@media(max-height:640px)]:py-1.5 [@media(max-height:640px)]:space-y-1.5'
            }`}
          >
            {isSidebarCollapsed ? (
              <div className="flex flex-col items-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => onUpdateSidebarMode('expanded')}
                  aria-label="Expand sidebar"
                  className="w-full h-8 inline-flex items-center justify-center rounded-lg border border-orange-200/85 dark:border-orange-500/30 bg-orange-50/75 dark:bg-orange-500/12 text-orange-700 dark:text-orange-300 hover:bg-orange-100/85 dark:hover:bg-orange-500/20 transition-colors"
                >
                  <PanelLeftOpen className="w-4 h-4" />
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
                    onClick={() => onUpdateSidebarMode('hidden')}
                    aria-label="Hide sidebar"
                    className="w-full h-7 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-stone-500 dark:text-stone-400 hover:text-stone-800 dark:hover:text-white hover:bg-stone-100/80 dark:hover:bg-[#261a13] transition-colors"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1 w-full pt-1.5 border-t border-stone-200/75 dark:border-[#35241a]">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('security')}
                    aria-label="Security and account profile"
                    className="w-7 h-7 rounded-full bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white font-semibold text-[10px] inline-flex items-center justify-center shrink-0 ring-1 ring-orange-500/25 hover:brightness-110 transition-all"
                  >
                    {userInitials}
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    aria-label="Sign Out"
                    className="w-7 h-7 inline-flex items-center justify-center rounded-lg border border-stone-200/90 dark:border-[#3d291d] bg-white/95 dark:bg-[#1a120d] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="w-full">
                  <ThemeSwitcher
                    preference={themePreference}
                    onChange={onChangeTheme}
                    variant="segmented"
                    fullWidth
                    showTitle={false}
                  />
                </div>

                <div className="p-2 rounded-xl border border-orange-200/75 dark:border-orange-500/25 bg-orange-50/55 dark:bg-orange-950/20 space-y-2">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('security')}
                    className="w-full flex items-center gap-2.5 text-left group"
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-600 via-orange-500 to-amber-600 text-white font-semibold text-xs flex items-center justify-center shrink-0">
                      {userInitials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-stone-900 dark:text-white truncate group-hover:text-orange-700 dark:group-hover:text-orange-300 transition-colors">
                        {user.fullName}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {user.organizationName} · {user.role}
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 pt-1 border-t border-orange-200/60 dark:border-orange-500/20">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('security')}
                      className="flex-1 min-h-[30px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:border-orange-300 hover:text-orange-800 dark:hover:border-orange-400/50 dark:hover:text-orange-200 transition-colors"
                    >
                      <Shield className="w-3 h-3 text-rose-500 shrink-0" aria-hidden="true" />
                      <span>Security</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('settings')}
                      className="flex-1 min-h-[30px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:border-orange-300 hover:text-orange-800 dark:hover:border-orange-400/50 dark:hover:text-orange-200 transition-colors"
                    >
                      <Settings className="w-3 h-3 text-orange-600 dark:text-orange-400 shrink-0" aria-hidden="true" />
                      <span>Settings</span>
                    </button>
                    <button
                      type="button"
                      onClick={onLogout}
                      aria-label="Sign Out"
                      className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-md border border-stone-200 dark:border-[#3d291d] bg-white dark:bg-[#1a120d] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      )}

      <TabletSidebarRail
        user={user}
        activeTab={activeTab}
        activeNotificationCount={activeNotificationCount}
        themePreference={themePreference}
        collapsed={tabletRailCollapsed}
        onExpandMenu={onOpenMobileMenu}
        onCollapseRail={onToggleTabletRail}
        onOpenPalette={onOpenPalette}
        onOpenNotifications={onOpenNotifications}
        onNavigateTab={onNavigateTab}
        onChangeTheme={onChangeTheme}
        onLogout={onLogout}
      />

      <MobileTabletDrawer
        open={mobileMenuOpen}
        user={user}
        organizations={organizations}
        switchingOrg={switchingOrg}
        activeTab={activeTab}
        activeDocPath={activeDocPath}
        favorites={favorites}
        collapsedSections={collapsedSections}
        activeNotificationCount={activeNotificationCount}
        themePreference={themePreference}
        getNavItemCount={getNavItemCount}
        onClose={onCloseMobileMenu}
        onOpenPalette={onOpenPalette}
        onOpenNotifications={onOpenNotifications}
        onSwitchOrg={onSwitchOrg}
        onToggleSection={onToggleSection}
        onSetAllSectionsCollapsed={onSetAllSectionsCollapsed}
        onNavigateTab={onNavigateTab}
        onOpenDoc={onOpenDoc}
        onToggleFavorite={onToggleFavorite}
        onChangeTheme={onChangeTheme}
        onLogout={onLogout}
      />
    </>
  );
}
