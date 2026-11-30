export type SidebarMode = 'expanded' | 'collapsed' | 'hidden';

export type WorkspaceItemKind = 'page' | 'account' | 'project' | 'worker' | 'doc';

export interface SavedWorkspaceItem {
  id: string;
  kind: WorkspaceItemKind;
  label: string;
  subtitle?: string;
  targetTab: string;
  docPath?: string;
  timestamp: number;
}

const SIDEBAR_MODE_KEY = 'wm_sidebar_mode';
const LEGACY_SIDEBAR_COLLAPSED_KEY = 'wm_sidebar_collapsed';

export function getSavedSidebarMode(): SidebarMode {
  if (typeof window === 'undefined') return 'expanded';
  const saved = window.localStorage.getItem(SIDEBAR_MODE_KEY);
  if (saved === 'expanded' || saved === 'collapsed' || saved === 'hidden') {
    return saved;
  }
  const legacyCollapsed = window.localStorage.getItem(LEGACY_SIDEBAR_COLLAPSED_KEY);
  if (legacyCollapsed === 'true') return 'collapsed';
  return 'expanded';
}

export function saveSidebarMode(mode: SidebarMode): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(SIDEBAR_MODE_KEY, mode);
  window.localStorage.setItem(LEGACY_SIDEBAR_COLLAPSED_KEY, String(mode === 'collapsed'));
}

function getPrefsScope(orgId?: string): string {
  return orgId ? `org:${orgId}` : 'global';
}

export function loadFavorites(orgId?: string): SavedWorkspaceItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`wm_favorites:${getPrefsScope(orgId)}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFavorites(items: SavedWorkspaceItem[], orgId?: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`wm_favorites:${getPrefsScope(orgId)}`, JSON.stringify(items.slice(0, 24)));
}

export function loadRecentItems(orgId?: string): SavedWorkspaceItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`wm_recent:${getPrefsScope(orgId)}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecentItems(items: SavedWorkspaceItem[], orgId?: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`wm_recent:${getPrefsScope(orgId)}`, JSON.stringify(items.slice(0, 12)));
}

export function isOnboardingDismissed(orgId?: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(`wm_onboarding_dismissed:${getPrefsScope(orgId)}`) === 'true';
}

export function setOnboardingDismissed(dismissed: boolean, orgId?: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`wm_onboarding_dismissed:${getPrefsScope(orgId)}`, String(dismissed));
}
