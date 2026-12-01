import {
  Activity,
  BookOpen,
  Building2,
  Cloud,
  Code2,
  Cpu,
  Database,
  GitBranch,
  Globe,
  History,
  Layers,
  LayoutDashboard,
  Rocket,
  RotateCcw,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';

export type NavTab =
  | 'overview'
  | 'accounts'
  | 'workers'
  | 'cloudflare_ai'
  | 'resources'
  | 'domains'
  | 'projects'
  | 'cicd'
  | 'deployments'
  | 'proxy'
  | 'history'
  | 'versions'
  | 'monitoring'
  | 'organizations'
  | 'team'
  | 'security_center'
  | 'security'
  | 'settings'
  | 'docs';

export interface NavSection {
  id: string;
  title: string;
  icon: typeof LayoutDashboard;
  accentClass: string;
  items: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard; keywords: string }>;
}

export const NAV_SECTIONS: NavSection[] = [
  {
    id: 'control-plane',
    title: 'Control Plane',
    icon: Layers,
    accentClass: 'text-zinc-400 dark:text-zinc-500',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard, keywords: 'dashboard home summary metrics charts' },
      { id: 'accounts', label: 'Cloudflare Accounts', icon: Cloud, keywords: 'tokens oauth import health' },
      { id: 'organizations', label: 'Organizations', icon: Building2, keywords: 'workspace tenant switch' },
    ],
  },
  {
    id: 'compute',
    title: 'Compute & Edge Code',
    icon: Cpu,
    accentClass: 'text-zinc-400 dark:text-zinc-500',
    items: [
      { id: 'workers', label: 'Workers', icon: Cpu, keywords: 'scripts inventory sync' },
      {
        id: 'cloudflare_ai',
        label: 'AI & AI Gateway',
        icon: Sparkles,
        keywords: 'workers ai gateway models inference playground providers analytics',
      },
      { id: 'projects', label: 'Projects', icon: Code2, keywords: 'ide editor codemirror bindings secrets' },
    ],
  },
  {
    id: 'data',
    title: 'Data & Domains',
    icon: Database,
    accentClass: 'text-zinc-400 dark:text-zinc-500',
    items: [
      {
        id: 'resources',
        label: 'Resources (D1/R2/KV)',
        icon: Database,
        keywords: 'sql console buckets namespaces queues durable objects routes',
      },
      {
        id: 'domains',
        label: 'Domains & DNS',
        icon: Globe,
        keywords: 'dns zones records nameservers ssl custom domains health wizard',
      },
    ],
  },
  {
    id: 'delivery',
    title: 'Delivery & Traffic',
    icon: Rocket,
    accentClass: 'text-zinc-400 dark:text-zinc-500',
    items: [
      { id: 'deployments', label: 'Deployments & Canary', icon: Rocket, keywords: 'bulk rollout release' },
      { id: 'cicd', label: 'Git Auto-Deploy', icon: GitBranch, keywords: 'github webhook triggers' },
      { id: 'proxy', label: 'Worker Proxy', icon: Globe, keywords: 'hostname routing gateway' },
      { id: 'history', label: 'Deployment History', icon: History, keywords: 'audit batches export' },
      { id: 'versions', label: 'Versions & Rollbacks', icon: RotateCcw, keywords: 'revisions snapshot revert' },
    ],
  },
  {
    id: 'governance',
    title: 'Governance & Security',
    icon: ShieldCheck,
    accentClass: 'text-zinc-400 dark:text-zinc-500',
    items: [
      { id: 'monitoring', label: 'Monitoring & Alerts', icon: Activity, keywords: 'analytics tail webhooks' },
      { id: 'security_center', label: 'Security Center', icon: ShieldAlert, keywords: 'waf firewall access zero trust turnstile events posture rules' },
      { id: 'team', label: 'Team & Permissions', icon: Users, keywords: 'members rbac invites roles' },
      { id: 'security', label: 'Security & Identity', icon: Shield, keywords: 'mfa totp passkeys sessions sso' },
      { id: 'settings', label: 'Settings', icon: Settings, keywords: 'preferences profile theme' },
    ],
  },
  {
    id: 'help',
    title: 'Help & Documentation',
    icon: BookOpen,
    accentClass: 'text-zinc-400 dark:text-zinc-500',
    items: [
      {
        id: 'docs',
        label: 'Documentation',
        icon: BookOpen,
        keywords: 'docs guide tutorial reference settings troubleshooting faq',
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((section) =>
  section.items.map((item) => ({ ...item, sectionTitle: section.title }))
);

export interface PaletteEntry {
  id: string;
  category: 'Favorite' | 'Navigation' | 'Settings' | 'Documentation' | 'Account' | 'Project' | 'Deployment' | 'Action';
  title: string;
  subtitle: string;
  keywords: string;
  onSelect: () => void;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
