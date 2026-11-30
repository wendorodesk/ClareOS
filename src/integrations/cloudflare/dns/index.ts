import { isDisallowedIpAddress } from '../../../proxy-worker/proxy-config';
import type { WorkerEnv } from '../../../worker/types';
import { CLOUDFLARE_API_BASE, createCloudflareSdk, createLegacyCloudflareClient, cloudflareJsonRequest, collectPaginated } from '../client';
import { CloudflareApiException, normalizeCloudflareError } from '../errors';

export const SUPPORTED_DNS_RECORD_TYPES = [
  'A',
  'AAAA',
  'CNAME',
  'TXT',
  'MX',
  'SRV',
  'NS',
  'CAA',
  'PTR',
] as const;

export type SupportedDnsRecordType = (typeof SUPPORTED_DNS_RECORD_TYPES)[number];

export interface DnsRecordInput {
  type: SupportedDnsRecordType;
  name: string;
  content: string;
  ttl?: number;
  proxied?: boolean;
  priority?: number;
  comment?: string;
}

function normalizeDnsHostname(raw: string): string {
  return raw.trim().replace(/\.$/, '').toLowerCase();
}

export function validateDnsRecordInput(input: DnsRecordInput): DnsRecordInput {
  const type = input.type;
  const name = input.name.trim();
  const content = input.content.trim();

  if (!name || name.length > 255 || /[\s\r\n\0]/.test(name)) {
    throw new CloudflareApiException('Invalid DNS record name.', 400);
  }
  if (!content || content.length > 4096 || /[\r\n\0]/.test(content)) {
    throw new CloudflareApiException('Invalid DNS record content.', 400);
  }

  const ttl = input.ttl ?? 1;
  if (ttl !== 1 && (ttl < 60 || ttl > 86400)) {
    throw new CloudflareApiException('DNS TTL must be 1 (Auto) or between 60 and 86400 seconds.', 400);
  }

  if (type === 'A') {
    const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(content);
    if (!ipv4Match) {
      throw new CloudflareApiException('A record content must be a valid IPv4 address.', 400);
    }
    const octets = ipv4Match.slice(1).map(Number);
    if (octets.some((o) => o < 0 || o > 255)) {
      throw new CloudflareApiException('A record IPv4 octets must be between 0 and 255.', 400);
    }
    if (input.proxied && isDisallowedIpAddress(content)) {
      throw new CloudflareApiException('Proxied A record cannot point to a private, loopback, or reserved IPv4 address.', 400);
    }
  } else if (type === 'AAAA') {
    if (!content.includes(':') || /[^0-9a-fA-F:]/.test(content)) {
      throw new CloudflareApiException('AAAA record content must be a valid IPv6 address.', 400);
    }
    if (input.proxied && isDisallowedIpAddress(content)) {
      throw new CloudflareApiException('Proxied AAAA record cannot point to a private, loopback, or reserved IPv6 address.', 400);
    }
  } else if (type === 'CNAME' || type === 'NS' || type === 'PTR') {
    const host = normalizeDnsHostname(content);
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.')) {
      throw new CloudflareApiException(`${type} target must be a valid public hostname.`, 400);
    }
  } else if (type === 'MX') {
    const host = normalizeDnsHostname(content);
    if (!host || !host.includes('.')) {
      throw new CloudflareApiException('MX target must be a valid mail exchanger hostname.', 400);
    }
    if (input.priority !== undefined && (input.priority < 0 || input.priority > 65535)) {
      throw new CloudflareApiException('MX priority must be between 0 and 65535.', 400);
    }
  }

  const proxyAllowed = type === 'A' || type === 'AAAA' || type === 'CNAME';
  return {
    type,
    name,
    content,
    ttl,
    proxied: proxyAllowed ? Boolean(input.proxied) : false,
    priority: input.priority,
    comment: input.comment?.trim() || undefined,
  };
}

export async function listZones(env: Pick<WorkerEnv, 'fetchImpl'>, token: string, accountId?: string) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await collectPaginated(
      sdk.zones.list({
        ...(accountId ? { account: { id: accountId } } : {}),
        per_page: 50,
      })
    );
  } catch (err) {
    try {
      const zones = await createLegacyCloudflareClient(env).listZones(token, accountId || '');
      return accountId ? zones.filter((z) => z.account?.id === accountId) : zones;
    } catch {
      throw normalizeCloudflareError(err, 'Failed to list DNS zones');
    }
  }
}

export async function createZone(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  accountId: string,
  domainName: string,
  jumpStart = false
) {
  const cleanDomain = normalizeDnsHostname(domainName);
  if (!cleanDomain || !cleanDomain.includes('.') || /[^a-z0-9.-]/.test(cleanDomain)) {
    throw new CloudflareApiException('Invalid domain name for Cloudflare zone.', 400);
  }
  const sdk = createCloudflareSdk(token, env);
  try {
    const zone = await sdk.zones.create({
      account: { id: accountId },
      name: cleanDomain,
      type: 'full',
    });
    if (zone && typeof zone === 'object' && 'id' in zone && (zone as { id?: unknown }).id) {
      return zone;
    }
    throw new Error('Cloudflare SDK returned empty zone payload');
  } catch (err) {
    try {
      const res = await cloudflareJsonRequest<Record<string, unknown>>(env, token, '/zones', {
        method: 'POST',
        body: JSON.stringify({
          name: cleanDomain,
          account: { id: accountId },
          jump_start: jumpStart,
          type: 'full',
        }),
      });
      return res.result;
    } catch {
      throw normalizeCloudflareError(err, 'Failed to create DNS zone');
    }
  }
}

export async function listDnsRecords(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  filters?: { name?: string; type?: string }
) {
  try {
    const sdk = createCloudflareSdk(token, env);
    return await collectPaginated(
      sdk.dns.records.list({
        zone_id: zoneId,
        ...(filters?.name ? { name: { exact: filters.name } } : {}),
        ...(filters?.type ? { type: filters.type as SupportedDnsRecordType } : {}),
        per_page: 100,
      })
    );
  } catch (err) {
    try {
      return await createLegacyCloudflareClient(env).listDnsRecords(token, zoneId, filters?.name);
    } catch {
      throw normalizeCloudflareError(err, 'Failed to list DNS records');
    }
  }
}

export async function createDnsRecord(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  input: DnsRecordInput
) {
  const validated = validateDnsRecordInput(input);
  try {
    const res = await cloudflareJsonRequest<Record<string, unknown>>(
      env,
      token,
      `/zones/${encodeURIComponent(zoneId)}/dns_records`,
      {
        method: 'POST',
        body: JSON.stringify(validated),
      }
    );
    return res.result;
  } catch (err) {
    throw normalizeCloudflareError(err, 'Failed to create DNS record');
  }
}

export async function updateDnsRecord(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  recordId: string,
  input: DnsRecordInput
) {
  const validated = validateDnsRecordInput(input);
  try {
    const res = await cloudflareJsonRequest<Record<string, unknown>>(
      env,
      token,
      `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(recordId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(validated),
      }
    );
    return res.result;
  } catch (err) {
    throw normalizeCloudflareError(err, 'Failed to update DNS record');
  }
}

export async function deleteDnsRecord(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  recordId: string
) {
  try {
    const res = await cloudflareJsonRequest<{ id: string }>(
      env,
      token,
      `/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(recordId)}`,
      { method: 'DELETE' }
    );
    return res.result;
  } catch (err) {
    throw normalizeCloudflareError(err, 'Failed to delete DNS record');
  }
}

export async function exportDnsBindZone(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string
): Promise<string> {
  const fetchFn = env.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const res = await fetchFn(
    `${CLOUDFLARE_API_BASE}/zones/${encodeURIComponent(zoneId)}/dns_records/export`,
    {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    throw new CloudflareApiException(`Failed to export DNS records (HTTP ${res.status})`, res.status);
  }
  return res.text();
}

export async function importDnsBindZone(
  env: Pick<WorkerEnv, 'fetchImpl'>,
  token: string,
  zoneId: string,
  bindContent: string,
  proxied = false
) {
  if (!bindContent.trim() || bindContent.length > 512 * 1024) {
    throw new CloudflareApiException('BIND zone payload must be non-empty and under 512 KB.', 400);
  }
  const fetchFn = env.fetchImpl ?? globalThis.fetch.bind(globalThis);
  const form = new FormData();
  form.append('file', new Blob([bindContent], { type: 'text/plain' }), 'zone.txt');
  form.append('proxied', proxied ? 'true' : 'false');

  const res = await fetchFn(
    `${CLOUDFLARE_API_BASE}/zones/${encodeURIComponent(zoneId)}/dns_records/import`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    }
  );
  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    result?: Record<string, unknown>;
    errors?: Array<{ message?: string }>;
  } | null;

  if (!res.ok || json?.success === false) {
    throw new CloudflareApiException(
      json?.errors?.[0]?.message || `BIND import failed (HTTP ${res.status})`,
      res.status
    );
  }
  return json?.result ?? {};
}
