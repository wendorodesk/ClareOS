import { afterEach, describe, expect, it } from 'vitest';
import { createTestEnv, registerTestUser } from './test-harness';

describe('Phase 2A — DNS & Domain Management', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  function createDomainCloudflareHarness(options?: {
    failAccountB?: boolean;
    denySslScope?: boolean;
    offlineDiagnostics?: boolean;
  }) {
    const cfAcctA = 'aa'.repeat(16);
    const cfAcctB = 'bb'.repeat(16);

    const zones = new Map<
      string,
      {
        id: string;
        name: string;
        status: string;
        type: string;
        paused: boolean;
        name_servers: string[];
        original_name_servers: string[];
        account: { id: string; name: string };
      }
    >([
      [
        'zone-a1',
        {
          id: 'zone-a1',
          name: 'alpha.example.com',
          status: 'active',
          type: 'full',
          paused: false,
          name_servers: ['ns1.cloudflare.example', 'ns2.cloudflare.example'],
          original_name_servers: ['old1.registrar.example'],
          account: { id: cfAcctA, name: 'Account Alpha' },
        },
      ],
      [
        'zone-b1',
        {
          id: 'zone-b1',
          name: 'beta.example.org',
          status: 'pending',
          type: 'full',
          paused: false,
          name_servers: ['ns3.cloudflare.example', 'ns4.cloudflare.example'],
          original_name_servers: [],
          account: { id: cfAcctB, name: 'Account Beta' },
        },
      ],
    ]);

    const recordsByZone = new Map<
      string,
      Array<{
        id: string;
        type: string;
        name: string;
        content: string;
        ttl: number;
        proxied: boolean;
        priority?: number;
        data?: Record<string, unknown>;
        comment?: string;
      }>
    >([
      [
        'zone-a1',
        [
          {
            id: 'rec-existing-a',
            type: 'A',
            name: 'api.alpha.example.com',
            content: '93.184.216.34',
            ttl: 1,
            proxied: true,
          },
          {
            id: 'rec-existing-cname',
            type: 'CNAME',
            name: 'docs.alpha.example.com',
            content: 'pages.example.net',
            ttl: 1,
            proxied: false,
          },
        ],
      ],
      ['zone-b1', []],
    ]);

    const customDomains = new Map<
      string,
      Array<{ id: string; hostname: string; zone_id: string; zone_name: string; service: string; environment: string }>
    >([
      [cfAcctA, []],
      [cfAcctB, []],
    ]);

    const zoneRoutes = new Map<string, Array<{ id: string; pattern: string; script?: string }>>([
      ['zone-a1', []],
      ['zone-b1', []],
    ]);

    let recSeq = 1;
    let zoneSeq = 1;
    let cdSeq = 1;
    let activationChecksTriggered = 0;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method || 'GET').toUpperCase();
      const headers = new Headers(init?.headers);
      const authHeader = headers.get('Authorization') || '';

      // Public DoH simulation
      if (url.startsWith('https://cloudflare-dns.com/dns-query')) {
        if (options?.offlineDiagnostics) {
          throw new Error('Network unreachable in offline mode');
        }
        const parsed = new URL(url);
        const name = (parsed.searchParams.get('name') || '').toLowerCase();
        const type = (parsed.searchParams.get('type') || 'A').toUpperCase();
        if (type === 'NS' && name === 'alpha.example.com') {
          return new Response(
            JSON.stringify({
              Status: 0,
              Answer: [
                { name, type: 2, data: 'ns1.cloudflare.example.', TTL: 300 },
                { name, type: 2, data: 'ns2.cloudflare.example.', TTL: 300 },
              ],
            }),
            { status: 200 }
          );
        }
        if (type === 'NS' && name === 'beta.example.org') {
          return new Response(
            JSON.stringify({
              Status: 0,
              Answer: [{ name, type: 2, data: 'old.registrar.example.', TTL: 300 }],
            }),
            { status: 200 }
          );
        }
        if (type === 'A') {
          return new Response(
            JSON.stringify({
              Status: 0,
              Answer: [{ name, type: 1, data: '93.184.216.34', TTL: 300 }],
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ Status: 0, Answer: [] }), { status: 200 });
      }

      // Live public HTTPS / origin probe simulation
      if (!url.startsWith('https://api.cloudflare.com')) {
        if (options?.offlineDiagnostics) {
          throw new Error('ECONNREFUSED offline probe');
        }
        return new Response('', { status: 200 });
      }

      if (url.includes('/user/tokens/verify')) {
        return new Response(JSON.stringify({ success: true, errors: [], result: { id: 'tok', status: 'active' } }));
      }

      if (url.endsWith(`/accounts/${cfAcctA}`)) {
        return new Response(JSON.stringify({ success: true, errors: [], result: { id: cfAcctA, name: 'Account Alpha' } }));
      }
      if (url.endsWith(`/accounts/${cfAcctB}`)) {
        return new Response(JSON.stringify({ success: true, errors: [], result: { id: cfAcctB, name: 'Account Beta' } }));
      }

      // List zones
      if (url.includes('/zones?')) {
        const parsed = new URL(url);
        const acctFilter = parsed.searchParams.get('account.id');
        if (acctFilter === cfAcctB && options?.failAccountB) {
          return new Response(
            JSON.stringify({ success: false, errors: [{ code: 9103, message: 'Unauthorized token for Account B' }] }),
            { status: 403 }
          );
        }
        const list = Array.from(zones.values()).filter((z) => !acctFilter || z.account.id === acctFilter);
        return new Response(
          JSON.stringify({ success: true, errors: [], result: list, result_info: { total_pages: 1 } })
        );
      }

      // Create zone
      if (url.endsWith('/zones') && method === 'POST') {
        const body = JSON.parse(String(init?.body || '{}')) as { name: string; account: { id: string } };
        const id = `zone-new-${zoneSeq++}`;
        const created = {
          id,
          name: body.name,
          status: 'pending',
          type: 'full',
          paused: false,
          name_servers: ['ns1.cloudflare.example', 'ns2.cloudflare.example'],
          original_name_servers: [],
          account: { id: body.account.id, name: 'Created Account' },
        };
        zones.set(id, created);
        recordsByZone.set(id, []);
        zoneRoutes.set(id, []);
        return new Response(JSON.stringify({ success: true, errors: [], result: created }));
      }

      // Activation check
      const actMatch = url.match(/\/zones\/([^/]+)\/activation_check$/);
      if (actMatch && method === 'PUT') {
        activationChecksTriggered++;
        const z = zones.get(actMatch[1]);
        if (!z) {
          return new Response(JSON.stringify({ success: false, errors: [{ message: 'Zone not found' }] }), { status: 404 });
        }
        z.status = 'active';
        return new Response(JSON.stringify({ success: true, errors: [], result: { id: z.id, status: 'active' } }));
      }

      // SSL settings / universal / verification
      if (url.match(/\/zones\/[^/]+\/(settings\/ssl|ssl\/universal\/settings|ssl\/verification)$/)) {
        if (options?.denySslScope || authHeader.includes('limited_token')) {
          return new Response(
            JSON.stringify({ success: false, errors: [{ code: 10000, message: 'Authentication error' }] }),
            { status: 403 }
          );
        }
        if (url.endsWith('/settings/ssl')) {
          return new Response(JSON.stringify({ success: true, errors: [], result: { value: 'full' } }));
        }
        if (url.endsWith('/ssl/universal/settings')) {
          return new Response(JSON.stringify({ success: true, errors: [], result: { enabled: true } }));
        }
        return new Response(
          JSON.stringify({ success: true, errors: [], result: [{ certificate_status: 'active' }] })
        );
      }

      // DNS record export/import
      const expMatch = url.match(/\/zones\/([^/]+)\/dns_records\/export$/);
      if (expMatch) {
        return new Response(`$ORIGIN ${zones.get(expMatch[1])?.name || 'example.com'}.\n@ 300 IN A 93.184.216.34\n`, {
          status: 200,
        });
      }

      // DNS CRUD
      const recItemMatch = url.match(/\/zones\/([^/]+)\/dns_records\/([^/?]+)$/);
      if (recItemMatch) {
        const [, zId, rId] = recItemMatch;
        const recs = recordsByZone.get(zId) || [];
        if (method === 'PUT') {
          const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
          const idx = recs.findIndex((r) => r.id === rId);
          if (idx === -1) {
            return new Response(JSON.stringify({ success: false, errors: [{ message: 'Not found' }] }), { status: 404 });
          }
          const updated = {
            ...recs[idx],
            type: String(body.type || recs[idx].type),
            name: String(body.name || recs[idx].name),
            content: String(body.content || (body.data ? JSON.stringify(body.data) : recs[idx].content)),
            ttl: Number(body.ttl ?? 1),
            proxied: Boolean(body.proxied),
            priority: typeof body.priority === 'number' ? body.priority : undefined,
            data: (body.data as Record<string, unknown>) || undefined,
            comment: typeof body.comment === 'string' ? body.comment : undefined,
          };
          recs[idx] = updated;
          return new Response(JSON.stringify({ success: true, errors: [], result: updated }));
        }
        if (method === 'DELETE') {
          const next = recs.filter((r) => r.id !== rId);
          recordsByZone.set(zId, next);
          return new Response(JSON.stringify({ success: true, errors: [], result: { id: rId } }));
        }
      }

      const recListMatch = url.match(/\/zones\/([^/]+)\/dns_records(\?.*)?$/);
      if (recListMatch) {
        const zId = recListMatch[1];
        const recs = recordsByZone.get(zId) || [];
        if (method === 'POST') {
          const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
          const created = {
            id: `rec-${recSeq++}`,
            type: String(body.type),
            name: String(body.name),
            content: String(
              body.content ||
                (body.type === 'SRV' && body.data
                  ? `${(body.data as { priority?: number }).priority} ${(body.data as { weight?: number }).weight} ${(body.data as { port?: number }).port} ${(body.data as { target?: string }).target}`
                  : body.type === 'CAA' && body.data
                    ? `${(body.data as { flags?: number }).flags} ${(body.data as { tag?: string }).tag} "${(body.data as { value?: string }).value}"`
                    : '')
            ),
            ttl: Number(body.ttl ?? 1),
            proxied: Boolean(body.proxied),
            priority: typeof body.priority === 'number' ? body.priority : undefined,
            data: (body.data as Record<string, unknown>) || undefined,
            comment: typeof body.comment === 'string' ? body.comment : undefined,
          };
          recs.push(created);
          recordsByZone.set(zId, recs);
          return new Response(JSON.stringify({ success: true, errors: [], result: created }));
        }
        const parsed = new URL(url);
        const nameFilter = parsed.searchParams.get('name.exact') || parsed.searchParams.get('name');
        const typeFilter = parsed.searchParams.get('type');
        const filtered = recs.filter(
          (r) =>
            (!nameFilter || r.name.toLowerCase() === nameFilter.toLowerCase()) &&
            (!typeFilter || r.type.toUpperCase() === typeFilter.toUpperCase())
        );
        return new Response(
          JSON.stringify({ success: true, errors: [], result: filtered, result_info: { total_pages: 1 } })
        );
      }

      // Workers Custom Domains
      const cdDeleteMatch = url.match(/\/accounts\/([^/]+)\/workers\/domains\/([^/]+)$/);
      if (cdDeleteMatch && method === 'DELETE') {
        const [, acct, cdId] = cdDeleteMatch;
        const list = customDomains.get(acct) || [];
        customDomains.set(
          acct,
          list.filter((c) => c.id !== cdId)
        );
        return new Response(JSON.stringify({ success: true, errors: [], result: null }));
      }
      const cdMatch = url.match(/\/accounts\/([^/]+)\/workers\/domains$/);
      if (cdMatch) {
        const acct = cdMatch[1];
        const list = customDomains.get(acct) || [];
        if (method === 'PUT') {
          const body = JSON.parse(String(init?.body || '{}')) as {
            hostname: string;
            zone_id: string;
            service: string;
            environment?: string;
          };
          const created = {
            id: `cd-${cdSeq++}`,
            hostname: body.hostname,
            zone_id: body.zone_id,
            zone_name: zones.get(body.zone_id)?.name || '',
            service: body.service,
            environment: body.environment || 'production',
          };
          list.push(created);
          customDomains.set(acct, list);
          return new Response(JSON.stringify({ success: true, errors: [], result: created }));
        }
        return new Response(JSON.stringify({ success: true, errors: [], result: list }));
      }

      // Zone Worker Routes
      const routesMatch = url.match(/\/zones\/([^/]+)\/workers\/routes$/);
      if (routesMatch) {
        return new Response(JSON.stringify({ success: true, errors: [], result: zoneRoutes.get(routesMatch[1]) || [] }));
      }

      // Single zone GET
      const zoneGetMatch = url.match(/\/zones\/([^/?]+)$/);
      if (zoneGetMatch && method === 'GET') {
        const z = zones.get(zoneGetMatch[1]);
        if (!z) {
          return new Response(JSON.stringify({ success: false, errors: [{ message: 'Zone not found' }] }), {
            status: 404,
          });
        }
        return new Response(JSON.stringify({ success: true, errors: [], result: z }));
      }

      return new Response(JSON.stringify({ success: true, errors: [], result: [] }));
    };

    return {
      cfAcctA,
      cfAcctB,
      zones,
      recordsByZone,
      customDomains,
      getActivationChecks: () => activationChecksTriggered,
      mockFetch,
    };
  }

  async function seedAccount(
    ctx: ReturnType<typeof createTestEnv>,
    reg: Awaited<ReturnType<typeof registerTestUser>>,
    cfAccountId: string,
    accountName: string,
    apiToken = 'cfat_valid_test_token_1234567890abcd'
  ) {
    await ctx.env.DB.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).bind(reg.user.id).run();
    const res = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/accounts/token', {
        method: 'POST',
        headers: {
          Cookie: `wm_session=${reg.sessionToken}`,
          'X-CSRF-Token': reg.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ accountName, cfAccountId, apiToken }),
      }),
      ctx.env
    );
    expect(res.status).toBe(201);
    const json = (await res.json()) as { account: { id: string } };
    return json.account.id;
  }

  it('1-2: discovers domains across multiple connected accounts, isolates account errors, creates zones, and rejects cross-account zone mismatch', async () => {
    const harness = createDomainCloudflareHarness({ failAccountB: true });
    const ctx = createTestEnv(harness.mockFetch);
    cleanups.push(ctx.cleanup);

    const reg = await registerTestUser(ctx.app, ctx.env, { email: 'multi@example.com' });
    const acctA = await seedAccount(ctx, reg, harness.cfAcctA, 'Alpha Account');
    const acctB = await seedAccount(ctx, reg, harness.cfAcctB, 'Beta Account');

    const listRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains', {
        headers: { Cookie: `wm_session=${reg.sessionToken}` },
      }),
      ctx.env
    );
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      domains: Array<{ zoneId: string; domainName: string; cloudflareManaged: boolean; registrarManagedNotice: string }>;
      accountErrors: Array<{ accountId: string; error: string }>;
    };
    expect(listBody.domains.some((d) => d.domainName === 'alpha.example.com')).toBe(true);
    expect(listBody.domains[0].cloudflareManaged).toBe(true);
    expect(listBody.domains[0].registrarManagedNotice.toLowerCase()).toContain('registrar');
    expect(listBody.accountErrors.length).toBe(1);
    expect(listBody.accountErrors[0].accountId).toBe(acctB);

    // Cross-account zone ownership check: querying zone-b1 (owned by cfAcctB) via acctA must fail with 403
    const mismatchRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/${acctA}/zones/zone-b1`, {
        headers: { Cookie: `wm_session=${reg.sessionToken}` },
      }),
      ctx.env
    );
    expect(mismatchRes.status).toBe(403);

    // Create new domain zone
    const createZoneRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains', {
        method: 'POST',
        headers: {
          Cookie: `wm_session=${reg.sessionToken}`,
          'X-CSRF-Token': reg.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ accountId: acctA, domainName: 'gamma.example.io' }),
      }),
      ctx.env
    );
    expect(createZoneRes.status).toBe(201);
    const createdZoneData = (await createZoneRes.json()) as { zone: { id: string; name: string } };
    expect(createdZoneData.zone.name).toBe('gamma.example.io');

    // Trigger zone activation check
    const verifyRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/${acctA}/zones/${createdZoneData.zone.id}/verify`, {
        method: 'POST',
        headers: {
          Cookie: `wm_session=${reg.sessionToken}`,
          'X-CSRF-Token': reg.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      }),
      ctx.env
    );
    expect(verifyRes.status).toBe(200);
    const verifyBody = (await verifyRes.json()) as { zone: { status: string; name_servers: string[] } };
    expect(verifyBody.zone.status).toBe('active');
    expect(verifyBody.zone.name_servers.length).toBeGreaterThan(0);
    expect(harness.getActivationChecks()).toBe(1);
  });

  it('3-6 & 11: supports full DNS CRUD across A, AAAA, CNAME, MX, TXT, NS, SRV, CAA; rejects invalid inputs, placeholder 192.0.2.1, proxy on ineligible types, duplicates/CNAME conflicts, and unconfirmed deletes', async () => {
    const harness = createDomainCloudflareHarness();
    const ctx = createTestEnv(harness.mockFetch);
    cleanups.push(ctx.cleanup);

    const reg = await registerTestUser(ctx.app, ctx.env, { email: 'dnscrud@example.com' });
    const acctA = await seedAccount(ctx, reg, harness.cfAcctA, 'Alpha Account');
    const authHeaders = {
      Cookie: `wm_session=${reg.sessionToken}`,
      'X-CSRF-Token': reg.csrfToken,
      'Content-Type': 'application/json',
    };

    // Valid records across A, AAAA, CNAME, MX, TXT, NS, SRV, CAA
    const validPayloads = [
      { type: 'A', name: 'web.alpha.example.com', content: '93.184.216.34', proxied: true, ttl: 1 },
      { type: 'AAAA', name: 'web6.alpha.example.com', content: '2606:2800:220:1:248:1893:25c8:1946', proxied: true, ttl: 300 },
      { type: 'CNAME', name: 'blog.alpha.example.com', content: 'edge.provider.net', proxied: true, ttl: 1 },
      { type: 'MX', name: 'alpha.example.com', content: 'mail.alpha.example.com', priority: 10, proxied: false },
      { type: 'TXT', name: '_dmarc.alpha.example.com', content: 'v=DMARC1; p=reject;', ttl: 3600 },
      { type: 'NS', name: 'sub.alpha.example.com', content: 'ns1.subdns.net', ttl: 3600 },
      { type: 'SRV', name: '_sip._tcp.alpha.example.com', priority: 10, weight: 5, port: 5060, target: 'sip.example.net' },
      { type: 'CAA', name: 'alpha.example.com', flags: 0, tag: 'issue', value: 'letsencrypt.org' },
    ];

    let createdAId = '';
    for (const payload of validPayloads) {
      const res = await ctx.app.fetch(
        new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(payload),
        }),
        ctx.env
      );
      expect(res.status, `Expected 201 for ${payload.type}`).toBe(201);
      const json = (await res.json()) as { record: { id: string } };
      if (payload.type === 'A') createdAId = json.record.id;
    }

    // Reject placeholder IP 192.0.2.1 & invalid IPv6 & missing MX priority & invalid CAA tag
    const invalidPayloads = [
      { type: 'A', name: 'bad1.alpha.example.com', content: '192.0.2.1', proxied: true },
      { type: 'A', name: 'bad2.alpha.example.com', content: '999.1.1.1', proxied: true },
      { type: 'AAAA', name: 'bad3.alpha.example.com', content: 'gggg::1', proxied: true },
      { type: 'MX', name: 'alpha.example.com', content: 'mail.alpha.example.com' }, // missing priority
      { type: 'SRV', name: '_sip._tcp.alpha.example.com', priority: 10, weight: 5, port: 99999, target: 'sip.example.net' },
      { type: 'CAA', name: 'alpha.example.com', flags: 0, tag: 'bogustag', value: 'letsencrypt.org' },
    ];

    for (const bad of invalidPayloads) {
      const res = await ctx.app.fetch(
        new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify(bad),
        }),
        ctx.env
      );
      expect(res.status).toBe(400);
    }

    // Reject proxied: true on non-proxyable record types
    for (const ineligible of ['MX', 'TXT', 'NS', 'SRV', 'CAA'] as const) {
      const base =
        ineligible === 'MX'
          ? { content: 'mx2.example.net', priority: 20 }
          : ineligible === 'TXT'
            ? { content: 'hello=world' }
            : ineligible === 'NS'
              ? { content: 'ns2.subdns.net' }
              : ineligible === 'SRV'
                ? { priority: 1, weight: 1, port: 443, target: 'svc.example.net' }
                : { flags: 0, tag: 'issue', value: 'pki.goog' };
      const res = await ctx.app.fetch(
        new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ type: ineligible, name: `test-${ineligible.toLowerCase()}.alpha.example.com`, proxied: true, ...base }),
        }),
        ctx.env
      );
      expect(res.status).toBe(400);
    }

    // Exact duplicate rejection (409) & CNAME exclusivity rejection (409)
    const dupRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ type: 'A', name: 'api.alpha.example.com', content: '93.184.216.34', proxied: true }),
      }),
      ctx.env
    );
    expect(dupRes.status).toBe(409);

    const cnameConflictRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ type: 'CNAME', name: 'api.alpha.example.com', content: 'other.example.net', proxied: true }),
      }),
      ctx.env
    );
    expect(cnameConflictRes.status).toBe(409);

    const aOnExistingCnameRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ type: 'A', name: 'docs.alpha.example.com', content: '93.184.216.34', proxied: true }),
      }),
      ctx.env
    );
    expect(aOnExistingCnameRes.status).toBe(409);

    // Update record
    const updateRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records/${createdAId}`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify({ type: 'A', name: 'web.alpha.example.com', content: '151.101.1.69', proxied: true, ttl: 300 }),
      }),
      ctx.env
    );
    expect(updateRes.status).toBe(200);

    // Delete requires confirm: true
    const unconfirmedDel = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records/${createdAId}`, {
        method: 'DELETE',
        headers: authHeaders,
        body: JSON.stringify({}),
      }),
      ctx.env
    );
    expect(unconfirmedDel.status).toBe(400);

    const confirmedDel = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records/${createdAId}`, {
        method: 'DELETE',
        headers: authHeaders,
        body: JSON.stringify({ confirm: true }),
      }),
      ctx.env
    );
    expect(confirmedDel.status).toBe(200);
  });

  it('7-9: runs Safe Domain Connection Wizard (plan + confirm), prevents silent overwrites, blocks SSRF targets, and uses zero 192.0.2.1 placeholders', async () => {
    const harness = createDomainCloudflareHarness();
    const ctx = createTestEnv(harness.mockFetch);
    ctx.env.dnsLookup = async (host) => {
      if (host === 'evil-rebind.example.net') return [{ address: '10.0.0.5', family: 4 }];
      return [{ address: '93.184.216.34', family: 4 }];
    };
    cleanups.push(ctx.cleanup);

    const reg = await registerTestUser(ctx.app, ctx.env, { email: 'wizard@example.com' });
    const acctA = await seedAccount(ctx, reg, harness.cfAcctA, 'Alpha Account');
    const authHeaders = {
      Cookie: `wm_session=${reg.sessionToken}`,
      'X-CSRF-Token': reg.csrfToken,
      'Content-Type': 'application/json',
    };

    // Seed a ClareOS project
    const projId = 'proj-domain-1';
    const nowIso = new Date().toISOString();
    await ctx.env.DB.prepare(
      `INSERT INTO worker_projects (id, organization_id, name, slug, compatibility_date, created_by, created_at, updated_at)
       VALUES (?, ?, 'Storefront App', 'storefront-worker', '2026-01-01', ?, ?, ?)`
    )
      .bind(projId, reg.user.organizationId, reg.user.id, nowIso, nowIso)
      .run();

    // SSRF checks on external origin wizard
    for (const ssrfTarget of [
      { originType: 'A', originTarget: '127.0.0.1' },
      { originType: 'A', originTarget: '169.254.169.254' },
      { originType: 'A', originTarget: '10.0.0.4' },
      { originType: 'A', originTarget: '192.0.2.1' },
      { originType: 'AAAA', originTarget: '::1' },
      { originType: 'CNAME', originTarget: 'localhost' },
      { originType: 'CNAME', originTarget: 'evil-rebind.example.net' },
    ]) {
      const ssrfRes = await ctx.app.fetch(
        new Request('https://test.worker-manager.local/api/domains/wizard/plan', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            accountId: acctA,
            zoneId: 'zone-a1',
            hostname: 'ext.alpha.example.com',
            destinationType: 'external_origin',
            ...ssrfTarget,
          }),
        }),
        ctx.env
      );
      expect(ssrfRes.status, `SSRF target ${ssrfTarget.originTarget} must be rejected`).toBe(400);
    }

    // Conflict warning & refusal to silently overwrite existing record ('api.alpha.example.com')
    const conflictPlanRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/wizard/plan', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'api.alpha.example.com',
          destinationType: 'external_origin',
          originType: 'A',
          originTarget: '151.101.1.69',
          proxied: true,
        }),
      }),
      ctx.env
    );
    expect(conflictPlanRes.status).toBe(200);
    const conflictPlanData = (await conflictPlanRes.json()) as {
      plan: { conflicts: Array<{ existingRecordId?: string }> };
    };
    expect(conflictPlanData.plan.conflicts.length).toBeGreaterThan(0);

    // Apply without allowOverwrite must return 409 (no silent overwrite)
    const blockedApplyRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/wizard/apply', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'api.alpha.example.com',
          destinationType: 'external_origin',
          originType: 'A',
          originTarget: '151.101.1.69',
          proxied: true,
          confirm: true,
        }),
      }),
      ctx.env
    );
    expect(blockedApplyRes.status).toBe(409);

    // Apply clean ClareOS App connection via Wizard (uses Custom Domain, zero 192.0.2.1!)
    const appPlanRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/wizard/plan', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'shop.alpha.example.com',
          destinationType: 'clareos_app',
          projectId: projId,
        }),
      }),
      ctx.env
    );
    expect(appPlanRes.status).toBe(200);
    const appPlanJson = (await appPlanRes.json()) as { plan: { proposedChanges: Array<{ summary: string }> } };
    expect(JSON.stringify(appPlanJson.plan)).not.toContain('192.0.2.1');

    const unconfirmedApply = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/wizard/apply', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'shop.alpha.example.com',
          destinationType: 'clareos_app',
          projectId: projId,
          confirm: false,
        }),
      }),
      ctx.env
    );
    expect(unconfirmedApply.status).toBe(400);

    const appApplyRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/wizard/apply', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'shop.alpha.example.com',
          destinationType: 'clareos_app',
          projectId: projId,
          confirm: true,
        }),
      }),
      ctx.env
    );
    expect(appApplyRes.status).toBe(201);
    const appApplied = (await appApplyRes.json()) as {
      mappingId: string;
      attachedCustomDomain: { id: string; hostname: string; service: string };
      verification: { readiness: { dnsConfigured: string; cloudflareRouteActive: string } };
    };
    expect(appApplied.attachedCustomDomain.hostname).toBe('shop.alpha.example.com');
    expect(appApplied.attachedCustomDomain.service).toBe('storefront-worker');
    expect(harness.customDomains.get(harness.cfAcctA)?.length).toBe(1);

    // Also test DNS-only wizard mode
    const dnsOnlyApply = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/wizard/apply', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'mailhost.alpha.example.com',
          destinationType: 'dns_only',
          confirm: true,
          dnsRecords: [{ type: 'TXT', name: 'mailhost', content: 'v=spf1 -all' }],
        }),
      }),
      ctx.env
    );
    expect(dnsOnlyApply.status).toBe(201);
  });

  it('10 & 11-14: manages app domain mappings, runs diagnostics with honest SSL unavailable reporting, and enforces RBAC, cross-org isolation, and audit logs', async () => {
    const harness = createDomainCloudflareHarness({ denySslScope: true, offlineDiagnostics: true });
    const ctx = createTestEnv(harness.mockFetch);
    cleanups.push(ctx.cleanup);

    const orgAdmin = await registerTestUser(ctx.app, ctx.env, { email: 'owner@example.com' });
    const acctA = await seedAccount(ctx, orgAdmin, harness.cfAcctA, 'Alpha Account');
    const adminHeaders = {
      Cookie: `wm_session=${orgAdmin.sessionToken}`,
      'X-CSRF-Token': orgAdmin.csrfToken,
      'Content-Type': 'application/json',
    };

    // Create an app domain mapping via /api/domains/mappings
    const mapRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/mappings', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'portal.alpha.example.com',
          targetScriptName: 'portal-worker',
          confirm: true,
        }),
      }),
      ctx.env
    );
    expect(mapRes.status).toBe(201);
    const mapped = (await mapRes.json()) as { mappingId: string };

    // Duplicate mapping on same hostname rejected with 409
    const dupMapRes = await ctx.app.fetch(
      new Request('https://test.worker-manager.local/api/domains/mappings', {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({
          accountId: acctA,
          zoneId: 'zone-a1',
          hostname: 'portal.alpha.example.com',
          targetScriptName: 'other-worker',
          confirm: true,
        }),
      }),
      ctx.env
    );
    expect(dupMapRes.status).toBe(409);

    // Run diagnostics when SSL permission denied & offline DoH/HTTPS -> must report 'unavailable' honestly
    const diagRes = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/${acctA}/zones/zone-a1/diagnostics`, {
        method: 'POST',
        headers: adminHeaders,
        body: JSON.stringify({ hostname: 'portal.alpha.example.com', mappingId: mapped.mappingId }),
      }),
      ctx.env
    );
    expect(diagRes.status).toBe(200);
    const diagBody = (await diagRes.json()) as {
      diagnostics: {
        checks: Array<{ key: string; status: string }>;
        readiness: { publicHttpsAvailable: string; cloudflareRouteActive: string };
      };
    };
    const sslCheck = diagBody.diagnostics.checks.find((c) => c.key === 'ssl');
    const nsCheck = diagBody.diagnostics.checks.find((c) => c.key === 'nameservers');
    const httpsCheck = diagBody.diagnostics.checks.find((c) => c.key === 'public_https');
    expect(sslCheck?.status).toBe('unavailable');
    expect(nsCheck?.status).toBe('unavailable');
    expect(httpsCheck?.status).toBe('unavailable');
    expect(diagBody.diagnostics.readiness.cloudflareRouteActive).toBe('ready');

    // Cross-organization isolation: Org B cannot read or mutate Org A's domains or mappings
    const orgB = await registerTestUser(ctx.app, ctx.env, { email: 'intruder@example.com' });
    await ctx.env.DB.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).bind(orgB.user.id).run();
    const orgBHeaders = {
      Cookie: `wm_session=${orgB.sessionToken}`,
      'X-CSRF-Token': orgB.csrfToken,
      'Content-Type': 'application/json',
    };

    const crossRead = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/${acctA}/zones/zone-a1`, {
        headers: { Cookie: `wm_session=${orgB.sessionToken}` },
      }),
      ctx.env
    );
    expect([403, 404]).toContain(crossRead.status);

    const crossDelMapping = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/mappings/${mapped.mappingId}`, {
        method: 'DELETE',
        headers: orgBHeaders,
        body: JSON.stringify({ confirm: true }),
      }),
      ctx.env
    );
    expect([403, 404]).toContain(crossDelMapping.status);

    // RBAC enforcement: viewer/operator in Org A cannot mutate DNS records or mappings
    const viewerUser = await registerTestUser(ctx.app, ctx.env, { email: 'viewer@example.com' });
    await ctx.env.DB.prepare(`UPDATE users SET email_verified = 1 WHERE id = ?`).bind(viewerUser.user.id).run();
    await ctx.env.DB.prepare(
      `UPDATE organization_members SET organization_id = ?, role = 'viewer' WHERE user_id = ?`
    )
      .bind(orgAdmin.user.organizationId, viewerUser.user.id)
      .run();
    await ctx.env.DB.prepare(`UPDATE sessions SET organization_id = ? WHERE user_id = ?`)
      .bind(orgAdmin.user.organizationId, viewerUser.user.id)
      .run();

    const viewerDnsWrite = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/dns/${acctA}/zones/zone-a1/records`, {
        method: 'POST',
        headers: {
          Cookie: `wm_session=${viewerUser.sessionToken}`,
          'X-CSRF-Token': viewerUser.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ type: 'TXT', name: 'rbac.alpha.example.com', content: 'denied' }),
      }),
      ctx.env
    );
    expect(viewerDnsWrite.status).toBe(403);

    // Safe mapping deletion requires confirm: true and removes custom domain from Cloudflare
    const badDel = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/mappings/${mapped.mappingId}`, {
        method: 'DELETE',
        headers: adminHeaders,
        body: JSON.stringify({}),
      }),
      ctx.env
    );
    expect(badDel.status).toBe(400);

    const goodDel = await ctx.app.fetch(
      new Request(`https://test.worker-manager.local/api/domains/mappings/${mapped.mappingId}`, {
        method: 'DELETE',
        headers: adminHeaders,
        body: JSON.stringify({ confirm: true }),
      }),
      ctx.env
    );
    expect(goodDel.status).toBe(200);
    const delBody = (await goodDel.json()) as { deleted: boolean; customDomainDeleted: boolean };
    expect(delBody.deleted).toBe(true);
    expect(delBody.customDomainDeleted).toBe(true);
    expect(harness.customDomains.get(harness.cfAcctA)?.length).toBe(0);

    // Audit logs recorded for domain actions
    const auditRows = await ctx.env.DB.prepare(
      `SELECT action FROM audit_logs WHERE organization_id = ?`
    )
      .bind(orgAdmin.user.organizationId)
      .all<{ action: string }>();
    const actions = auditRows.results.map((r) => r.action);
    expect(actions).toContain('domain.wizard.applied');
    expect(actions).toContain('domain.mapping.deleted');
  });
});
