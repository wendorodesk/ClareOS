import { Globe } from 'lucide-react';
import type { AccountResourceSummary } from '../../types/api';
import { StatusIndicator } from '../StatusIndicator';
import { Button } from '../ui/Button';
import { EmptyState } from '../ui/EmptyState';
import { Select } from '../ui/FormControls';

interface DomainsAndZonesPanelProps {
  resources: AccountResourceSummary | null;
  selectedZoneId: string;
  onSelectZoneId: (id: string) => void;
  zoneRoutes: Array<{ id: string; pattern: string; script?: string }>;
  routesLoading: boolean;
  onInspectRoutes: (zoneId: string) => void;
}

export function DomainsAndZonesPanel({
  resources,
  selectedZoneId,
  onSelectZoneId,
  zoneRoutes,
  routesLoading,
  onInspectRoutes,
}: DomainsAndZonesPanelProps) {
  return (
    <div className="p-5 space-y-6 text-xs">
      <div>
        <h3 className="text-sm font-semibold text-stone-900 dark:text-white mb-2.5">
          Workers Custom Domains ({resources?.customDomains?.length ?? 0})
        </h3>
        {!resources?.customDomains || resources.customDomains.length === 0 ? (
          <EmptyState
            icon={Globe}
            title="No Custom Domains configured"
            description="Workers attached directly to custom domains on this account will appear here."
          />
        ) : (
          <div className="overflow-x-auto border border-stone-200/80 dark:border-[#35241a] rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#35241a] bg-orange-50/50 dark:bg-[#120c09] text-stone-500 dark:text-stone-400">
                  <th className="py-2.5 px-3 font-medium">Hostname</th>
                  <th className="py-2.5 px-3 font-medium">Worker Service</th>
                  <th className="py-2.5 px-3 font-medium">Zone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
                {resources.customDomains.map((cd) => (
                  <tr key={cd.id} className="hover:bg-orange-50/40 dark:hover:bg-[#221710]/60">
                    <td className="py-2.5 px-3 font-mono font-medium text-stone-900 dark:text-white">{cd.hostname}</td>
                    <td className="py-2.5 px-3 font-mono text-orange-600 dark:text-orange-400">{cd.service}</td>
                    <td className="py-2.5 px-3 text-stone-600 dark:text-stone-300">{cd.zone_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="pt-5 border-t border-stone-200 dark:border-[#35241a] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-stone-900 dark:text-white">Zone Worker Routes Inspector</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              compact
              aria-label="Select Cloudflare zone"
              value={selectedZoneId}
              onChange={(e) => onSelectZoneId(e.target.value)}
              className="w-auto"
            >
              {(!resources?.zones || resources.zones.length === 0) && <option value="">No zones</option>}
              {resources?.zones?.map((zItem) => (
                <option key={zItem.id} value={zItem.id}>
                  {zItem.name} ({zItem.status})
                </option>
              ))}
            </Select>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onInspectRoutes(selectedZoneId)}
              disabled={!selectedZoneId || routesLoading}
              loading={routesLoading}
            >
              {routesLoading ? 'Loading...' : 'Inspect Routes'}
            </Button>
          </div>
        </div>

        {zoneRoutes.length > 0 && (
          <div className="overflow-x-auto border border-stone-200/80 dark:border-[#35241a] rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-stone-200 dark:border-[#35241a] bg-orange-50/50 dark:bg-[#120c09] text-stone-500 dark:text-stone-400">
                  <th className="py-2.5 px-3 font-medium">Route Pattern</th>
                  <th className="py-2.5 px-3 font-medium">Target Worker Script</th>
                  <th className="py-2.5 px-3 font-medium">Route ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-[#2a1d15]">
                {zoneRoutes.map((r) => (
                  <tr key={r.id} className="hover:bg-orange-50/40 dark:hover:bg-[#221710]/60">
                    <td className="py-2.5 px-3 font-mono font-medium text-stone-900 dark:text-white">{r.pattern}</td>
                    <td className="py-2.5 px-3 font-mono">
                      {r.script ? (
                        <span className="text-emerald-700 dark:text-emerald-400">{r.script}</span>
                      ) : (
                        <StatusIndicator status="Disabled" />
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-stone-400">{r.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
