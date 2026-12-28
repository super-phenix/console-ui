// Fake Superphenix API + Kratos for `make dev`. Zero dependencies: run with `node dev/mock-server/index.ts`
// (Node >= 22.18 strips the types natively). State is in memory and resets on restart.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import {
  AZS, EVENT_TYPES, GROUPS, ORGANIZATIONS, PERMISSION_SETS, USER, auditEvents,
} from './fixtures.ts';
import type { UpdateVPC } from '../../src/app/03_products/00_shared/models/network/vpc/create-vpc.model.ts';
import type { PeeringAddressing, PeeringInput } from '../../src/app/03_products/00_shared/models/network/vpc/vpc.model.ts';
import type { Product, ProductInstance, ProductVPC } from '../../src/app/03_products/00_shared/models/product.model.ts';
import { CATALOG, VM_PREFERENCE, refreshPeerings, savedPeering, seedProducts } from './products.ts';

const PORT = Number(process.env.MOCK_PORT ?? 8080);
const UI_ORIGIN = process.env.MOCK_UI_ORIGIN ?? 'http://localhost:4200';
const SELF = `http://localhost:${PORT}`;
const COOKIE = 'mock_session';
const NIL_UUID = '00000000-0000-0000-0000-000000000000';

// Every permission the UI knows about, read from the app so the list never drifts.
const ALL_PERMISSIONS = [
  ...readFileSync(new URL('../../src/app/99_shared/models/permissions/permission.enum.ts', import.meta.url), 'utf8')
    .matchAll(/=\s*'(\w+)'/g),
].map(m => m[1]);

const PRODUCT_TYPES = new Set([
  'instance', 'instance-snapshot', 'disk', 'snapshot', 'vpc', 'subnet', 'eip',
  'load-balancer', 'security-group', 'kaas', 'baas', 'bucket', 'ssh',
]);

const products = seedProducts();
const events = auditEvents();
const quotas = new Map<string, Record<string, string>>();
let seq = 100;

// --- helpers ---------------------------------------------------------------------------------------------

function fakeJwt(): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: USER.id, exp })}.mock`;
}

function send(res: ServerResponse, status: number, body?: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

const redirect = (res: ServerResponse, to: string, headers: Record<string, string> = {}): void => {
  res.writeHead(302, { Location: to, ...headers }).end();
};

const setSession = `${COOKIE}=1; Path=/; SameSite=Lax; Max-Age=86400`;
const clearSession = `${COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;
const hasSession = (req: IncomingMessage) => (req.headers.cookie ?? '').includes(`${COOKIE}=1`);
// Like the real API: only /v1/session uses the cookie, every other call carries the access token.
const hasToken = (req: IncomingMessage) => (req.headers.authorization ?? '').startsWith('Bearer ');

async function readBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString();
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}

const findOrg = (id: string) => ORGANIZATIONS.find(o => o.id === id);

// --- Kratos ----------------------------------------------------------------------------------------------

function node(name: string, type: string, label: string, opts: { required?: boolean; value?: string; id?: number } = {}) {
  return {
    type: 'input', group: type === 'submit' ? 'password' : 'default',
    attributes: { node_type: 'input', name, type, value: opts.value ?? '', required: opts.required ?? false, disabled: false },
    messages: [],
    meta: { label: { id: opts.id ?? 0, text: label, type: 'info' } },
  };
}

function flow(kind: 'login' | 'registration') {
  const id = `mock-${kind}-flow`;
  const isLogin = kind === 'login';
  return {
    id, type: 'browser', state: 'choose_method',
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    issued_at: new Date().toISOString(),
    request_url: `${SELF}/kratos/self-service/${kind}/browser`,
    ui: {
      action: `${SELF}/kratos/self-service/${kind}?flow=${id}`, method: 'POST', messages: [],
      nodes: [
        node('identifier', 'text', 'Email (any value works)', { required: true, id: 1070004 }),
        node('password', 'password', 'Password (any value works)', { required: true, id: 1070001 }),
        node('method', 'submit', isLogin ? 'Sign in' : 'Sign up', { value: 'password', id: isLogin ? 1010001 : 1040001 }),
      ],
    },
  };
}

function kratos(req: IncomingMessage, res: ServerResponse, path: string): boolean {
  const m = path.match(/^\/kratos\/self-service\/(\w+)\/(browser|flows)$/);
  if (m && req.method === 'GET') {
    const [, kind] = m;
    if (kind === 'login' || kind === 'registration') { send(res, 200, flow(kind)); return true; }
    if (kind === 'logout') { send(res, 200, { logout_url: `${SELF}/kratos/logout?token=mock` }); return true; }
    send(res, 404, { error: { code: 404, status: 'Not Found', message: 'Not available in mock mode' } });
    return true;
  }
  const submit = path.match(/^\/kratos\/self-service\/(login|registration)$/);
  if (submit && req.method === 'POST') {
    send(res, 200, { id: 'mock-session', active: true }, { 'Set-Cookie': setSession });
    return true;
  }
  if (path === '/kratos/logout') {
    const to = new URL(req.url!, SELF).searchParams.get('return_to') ?? UI_ORIGIN;
    redirect(res, to, { 'Set-Cookie': clearSession });
    return true;
  }
  return false;
}

// --- Superphenix API -------------------------------------------------------------------------------------

async function api(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const method = req.method!;
  const p = url.pathname.split('/').filter(Boolean);
  const body = method === 'GET' || method === 'DELETE' ? {} : await readBody(req);

  if (p[0] === 'v1') {
    if (p[1] === 'session') {
      const returnTo = url.searchParams.get('return_to');
      if (returnTo) return redirect(res, returnTo, { 'Set-Cookie': setSession });
      if (!hasSession(req)) return send(res, 401, { message: 'unauthenticated' });
      return send(res, 200, { session: fakeJwt(), user: USER });
    }
    if (p[1] === 'logout') return redirect(res, UI_ORIGIN, { 'Set-Cookie': clearSession });
    if (!hasToken(req)) return send(res, 401, { message: 'unauthenticated' });

    if (p[1] === 'whoami') return send(res, 200, USER);
    if (p[1] === 'invite-code') return send(res, 200, { inviteCode: USER.inviteCode });
    if (p[1] === 'user' && p[2] === 'audit-log') return userAudit(res, url, p[3]);

    if (p[1] === 'organization') {
      if (p.length === 2 && method === 'POST') {
        const org = { ...ORGANIZATIONS[0], ownerId: USER.id, id: `org-${++seq}`, name: body.name, users: [], projects: [] };
        ORGANIZATIONS.push(org);
        USER.personalOrg = [...ORGANIZATIONS];
        return send(res, 200, org);
      }
      return organization(req, res, url, p, body);
    }
    return unhandled(res, method, url);
  }

  if (p[1] === 'api' && p[2] === 'spx-ctrl' && hasToken(req)) return product(res, method, url, p.slice(3), body);
  if (!hasToken(req)) return send(res, 401, { message: 'unauthenticated' });
  return unhandled(res, method, url);
}

function userAudit(res: ServerResponse, url: URL, sub?: string) {
  if (sub === 'event-types') return send(res, 200, { items: EVENT_TYPES });
  if (sub === 'retention') return send(res, 200, { retentionDays: 90 });
  return auditPage(res, url);
}

function auditPage(res: ServerResponse, url: URL) {
  const limit = Number(url.searchParams.get('limit') ?? 25);
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const types = url.searchParams.getAll('eventType');
  const q = url.searchParams;
  const from = q.get('from') ? Date.parse(q.get('from')!) : undefined;
  const to = q.get('to') ? Date.parse(q.get('to')!) : undefined;
  const filtered = events.filter(
    e =>
      (!types.length || types.includes(e.eventType)) &&
      (!q.get('status') || e.status === q.get('status')) &&
      (!q.get('projectId') || e.projectId === q.get('projectId')) &&
      (!q.get('resourceType') || e.resourceType === q.get('resourceType')) &&
      (!q.get('resourceId') || e.resourceId === q.get('resourceId')) &&
      (!q.get('userEmail') || e.userEmail === q.get('userEmail')) &&
      (from === undefined || e.startedAt.getTime() >= from) &&
      (to === undefined || e.startedAt.getTime() <= to)
  );
  send(res, 200, { items: filtered.slice(offset, offset + limit), total: filtered.length, limit, offset });
}

function organization(req: IncomingMessage, res: ServerResponse, url: URL, p: string[], body: any) {
  const method = req.method!;
  const org = findOrg(p[2]);
  if (!org) return send(res, 404, { message: 'organization not found' });
  const sub = p[3];

  if (!sub) {
    if (method === 'DELETE') {
      ORGANIZATIONS.splice(ORGANIZATIONS.indexOf(org), 1);
      USER.personalOrg = [...ORGANIZATIONS];
      return send(res, 200, {});
    }
    if (method === 'POST') Object.assign(org, body);
    return send(res, 200, org);
  }
  switch (sub) {
    case 'az-list': return send(res, 200, AZS);
    case 'transfer': return send(res, 200, {});
    case 'project': {
      if (method === 'POST') {
        const existing = org.projects.find(x => x.id === body.id);
        if (existing) existing.name = body.name;
        else org.projects.push({ id: `proj-${++seq}`, name: body.name });
      } else if (method === 'DELETE') {
        org.projects = org.projects.filter(x => x.id !== url.searchParams.get('projectId'));
      }
      return send(res, 200, {});
    }
    case 'quota': {
      // Project quotas saved through PUT .../project/:pid/quota (keys without an AZ segment).
      const projectQuotas = org.projects.flatMap(pr => {
        const limit = quotas.get(`${org.id}/${pr.id}`);
        return limit ? [{ projectId: pr.id, organizationId: org.id, limit }] : [];
      });
      return send(res, 200, { organizationId: org.id, unlimited: true, allocated: {}, projectQuotas });
    }
    case 'audit-log':
      if (p[4] === 'event-types') return send(res, 200, { items: EVENT_TYPES });
      if (p[4] === 'retention') {
        const days = method === 'POST' ? (body.retentionDays ?? 90) : 90;
        return send(res, 200, { retentionDays: days, isDefault: days === 90, defaultDays: 90, minDays: 7, maxDays: 365 });
      }
      return auditPage(res, url);
    case 'iam': return iam(res, method, url, org, p.slice(4), body);
  }
  return unhandled(res, method, url);
}

function iam(res: ServerResponse, method: string, url: URL, org: (typeof ORGANIZATIONS)[number], p: string[], body: any) {
  switch (p[0]) {
    case 'permissions': return send(res, 200, ALL_PERMISSIONS);
    case 'permissionSets': return send(res, 200, PERMISSION_SETS);
    case 'invite':
      if (method === 'DELETE') org.users = org.users.filter(u => u.user.id !== url.searchParams.get('userId'));
      return send(res, 200, {});
    case 'group': {
      if (method === 'GET') return send(res, 200, GROUPS);
      if (method === 'DELETE') {
        const i = GROUPS.findIndex(g => g.id === url.searchParams.get('groupId'));
        if (i >= 0) GROUPS.splice(i, 1);
        return send(res, 200, {});
      }
      if (p[2] === 'duplicate') {
        const src = GROUPS.find(g => g.id === p[1]);
        const copy = { ...src!, id: `grp-${++seq}`, name: body.name, predefinedKey: undefined };
        GROUPS.push(copy);
        return send(res, 200, copy);
      }
      // The UI sends the nil UUID for a new group; the real API assigns the id.
      const isNew = !body.id || body.id === NIL_UUID;
      const i = isNew ? -1 : GROUPS.findIndex(g => g.id === body.id);
      const saved = { ...body, id: isNew ? `grp-${++seq}` : body.id };
      if (i >= 0) GROUPS[i] = saved; else GROUPS.push(saved);
      return send(res, 200, saved);
    }
  }
  return unhandled(res, method, url);
}

// Project quota lives under /v1/organization/:org/project/:pid/quota; handled here to keep organization() small.
function projectQuota(res: ServerResponse, method: string, org: string, pid: string, az: string | undefined, body: any) {
  const key = `${org}/${pid}${az ? '/' + az : ''}`;
  if (method === 'PUT') { quotas.set(key, body); return send(res, 200, { projectId: pid, organizationId: org, codeAZ: az, limit: body }); }
  if (method === 'DELETE') { quotas.delete(key); return send(res, 200, {}); }
  const limit = quotas.get(`${org}/${pid}`);
  return send(res, 200, {
    projectId: pid, organizationId: org, unlimited: !limit, limit, allocated: {},
    azQuotas: AZS.map(a => ({ codeAZ: a.code, available: true, used: {}, limit: quotas.get(`${org}/${pid}/${a.code}`) })),
  });
}

// /{org}/api/spx-ctrl/[{az}/]{project}/{type}[/{id}[/{action}]]
const SUMMARY_KEYS: Record<string, string> = {
  instance: 'instance', 'instance-snapshot': 'vmSnapshot', disk: 'disk', snapshot: 'snapshot', baas: 'baas',
  bucket: 'bucket', vpc: 'vpc', subnet: 'subnet', eip: 'eip', 'load-balancer': 'loadBalancer',
  'security-group': 'securityGroup', kaas: 'kaas',
};

// Project overview for the dashboard, computed from the in-memory products.
function summary(res: ServerResponse) {
  const counts: Record<string, number> = {};
  const countsByAz: Record<string, number> = {};
  const recent: object[] = [];
  for (const [type, key] of Object.entries(SUMMARY_KEYS)) {
    const items = products[type] ?? [];
    counts[key] = items.length;
    for (const x of items) {
      const az = String(x.codeAZ ?? '');
      countsByAz[az] = (countsByAz[az] ?? 0) + 1;
      recent.push({ id: x.id, eid: x.eid, productName: x.productName, productType: key, codeAz: az, createdAt: new Date().toISOString() });
    }
  }
  send(res, 200, { counts, countsByAz, quota: { used: recent.length, limit: 100 }, recent: recent.slice(-5) });
}

function product(res: ServerResponse, method: string, url: URL, r: string[], body: any) {
  if (r.length === 2 && r[1] === 'summary') return summary(res);
  const catalog = catalogRoute(res, method, r);
  if (catalog) return;
  const typeIdx = r.findIndex((seg, i) => i >= 1 && i <= 2 && PRODUCT_TYPES.has(seg));
  if (typeIdx < 0) return unhandled(res, method, url);
  const az = typeIdx === 2 ? r[0] : undefined;
  const type = r[typeIdx];
  const tail = r.slice(typeIdx + 1);
  const store = (products[type] ??= []);

  if (tail.length === 0) {
    if (method === 'GET') return send(res, 200, store.filter(x => !az || x.codeAZ === az));
    const name = body?.general?.productName ?? body?.productName ?? `${type}-${++seq}`;
    const id = `${type}-${++seq}`;
    store.push({ id, eid: id, productName: name, codeAZ: az, gitops: 'false' });
    return send(res, 200, { eid: id });
  }
  const item = store.find(x => x.eid === tail[0] || x.id === tail[0]);
  if (tail.length === 1) {
    if (!item) return send(res, 404, { message: 'not found' });
    if (method === 'DELETE') {
      store.splice(store.indexOf(item), 1);
      if (type === 'vpc') refreshPeerings(store);
      return send(res, 200, {});
    }
    if (method === 'POST' && type === 'vpc') { updateVpc(store, item, body); return send(res, 200, { eid: item.eid }); }
    return send(res, 200, item);
  }
  // Sub-resources and actions
  const action = tail.slice(1).join('/');
  if (action === 'advanced-options') return send(res, 200, { blocks: [] });
  if (type === 'vpc' && action === 'peering/candidates') return send(res, 200, peeringCandidates(store, item));
  if (action === 'has-eip') return send(res, 200, { hasEIP: type === 'subnet' && item?.productName === 'subnet-web' });
  if (type === 'kaas' && (action === 'instances' || action === 'netpols')) {
    return send(res, 200, []); // cluster members are not mocked
  }
  if (action === 'start' || action === 'stop' || action === 'stop-force' || action === 'restart') {
    setVmPower(item, action);
  }
  return send(res, 200, {}); // other actions: clone, restore, ...
}

// VPCs of the same AZ that the VPC can peer with
function peeringCandidates(store: ProductVPC[], item: ProductVPC | undefined) {
  const declares = (from: ProductVPC, to?: ProductVPC) => !!from.vpc?.spec.peerings?.some(p => p.vpc === to?.eid);
  return store.filter(x => item && x !== item && x.codeAZ === item.codeAZ).map(x => ({
    eid: x.eid, id: x.id, productName: x.productName, gitops: x.gitops, peered: declares(item!, x),
    declaresPeering: declares(x, item), reciprocalAllowed: !declares(x, item) && x.gitops !== 'true',
  }));
}

const sameAddressing = (a: PeeringAddressing, b: PeeringAddressing) =>
  a.range === b.range && a.localConnectIP === b.localConnectIP && a.remoteConnectIP === b.remoteConnectIP;

function updateVpc(store: ProductVPC[], item: ProductVPC, body: UpdateVPC) {
  item.productName = body.general.productName;
  const spec = item.vpc?.spec;
  if (!spec) return;
  if (body.staticRoutes) {
    // The routes of the NAT gateways are sent back without autoGenerated, which the controller computes
    const generated = spec.staticRoutes.filter(x => x.autoGenerated);
    spec.staticRoutes = body.staticRoutes.map(route => ({
      ...route,
      autoGenerated: generated.some(x => x.policy === route.policy && x.cidr === route.cidr
        && x.nextHopIP === route.nextHopIP && x.routeTable === route.routeTable),
    }));
  }
  if (body.peerings) {
    const before = spec.peerings ?? [];
    spec.peerings = body.peerings.map(input => {
      const peer = store.find(x => x.eid === input.vpc);
      if (input.reciprocal) declareReciprocal(item, input, peer);
      return before.find(p => p.vpc === input.vpc && sameAddressing(p, input)) ?? savedPeering(item.eid, input);
    });
    refreshPeerings(store);
  }
}

// Declares the peering on the peer too, unless it already does
function declareReciprocal(item: ProductVPC, { type, range, localConnectIP, remoteConnectIP }: PeeringInput, peer?: ProductVPC) {
  if (!peer?.vpc || peer.vpc.spec.peerings?.some(p => p.vpc === item.eid)) return;
  const [ip, prefix] = localConnectIP?.split('/') ?? [];
  const mirror: PeeringInput = {
    type, vpc: item.eid, range, localConnectIP: ip && `${remoteConnectIP}/${prefix}`, remoteConnectIP: ip,
  };
  (peer.vpc.spec.peerings ??= []).push(savedPeering(peer.eid, mirror));
}

// Catalog / lookup endpoints: /{az}/{project}/{name}[/...] and /{project}/kube-versions
function catalogRoute(res: ServerResponse, method: string, r: string[]): boolean {
  const idx = r.findIndex((seg, i) => i >= 1 && i <= 2 && seg in CATALOG);
  if (idx < 0 || method !== 'GET') return false;
  const [name, sub, subSub] = r.slice(idx);
  if (name === 'vm-type' && sub) {
    send(res, 200, subSub === 'advanced-options' ? { blocks: [] } : { ...VM_PREFERENCE, name: sub });
  } else {
    send(res, 200, CATALOG[name]);
  }
  return true;
}

// Flips the VM state so start/stop/restart are visible in the UI.
function setVmPower(item: Product | undefined, action: string) {
  const vm = (item as ProductInstance | undefined)?.vm;
  if (!vm) return;
  const running = action === 'start' || action === 'restart';
  vm.status.printableStatus = running ? 'Running' : 'Stopped';
  vm.status.ready = running;
  vm.spec.runStrategy = running ? 'Always' : 'Halted';
}

function unhandled(res: ServerResponse, method: string, url: URL) {
  console.warn(`[mock] unhandled ${method} ${url.pathname} -> ${method === 'GET' ? '[]' : '{}'}`);
  send(res, 200, method === 'GET' ? [] : {});
}

// --- server ----------------------------------------------------------------------------------------------

createServer(async (req, res) => {
  const url = new URL(req.url!, SELF);
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin ?? UI_ORIGIN);
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Vary', 'Origin');
  if (req.method === 'OPTIONS') return void res.writeHead(204).end();

  try {
    if (url.pathname.startsWith('/kratos/') && kratos(req, res, url.pathname)) return;
    const pq = url.pathname.match(/^\/v1\/organization\/([^/]+)\/project\/([^/]+)\/quota(?:\/az\/([^/]+))?$/);
    if (pq && hasToken(req)) {
      const body = req.method === 'PUT' ? await readBody(req) : {};
      return projectQuota(res, req.method!, pq[1], pq[2], pq[3], body);
    }
    await api(req, res, url);
  } catch (err) {
    console.error('[mock] error', err);
    if (!res.headersSent) send(res, 500, { message: String(err) });
  }
}).listen(PORT, () => console.log(`[mock] Superphenix mock backend on ${SELF} (UI origin ${UI_ORIGIN})`));
