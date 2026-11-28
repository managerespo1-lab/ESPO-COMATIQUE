import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import {
  isShopLicensed,
  registerOwnerIfAdmin,
  restoreLicenseFromReceipt,
} from './serverLicense';
import { getServerSecrets } from './serverSecrets';

export type CollaboratorRole =
  | 'chargeur'
  | 'livreur'
  | 'facturier'
  | 'polyvalent';

export type CollaboratorPermission =
  | 'view_orders'
  | 'claim_order'
  | 'prepare_order'
  | 'deliver_order'
  | 'send_order'
  | 'view_invoices'
  | 'calcul_auto'
  | 'scan_qr';

export const ALLOWED_PERMISSIONS: CollaboratorPermission[] = [
  'view_orders',
  'claim_order',
  'prepare_order',
  'deliver_order',
  'send_order',
  'view_invoices',
  'calcul_auto',
  'scan_qr',
];

export const ALLOWED_ROLES: CollaboratorRole[] = [
  'chargeur',
  'livreur',
  'facturier',
  'polyvalent',
];

interface StoredDevice {
  id: string;
  shopId: string;
  label: string;
  role: CollaboratorRole;
  permissions: CollaboratorPermission[];
  active: boolean;
  pairingId: string;
  codeSalt: string;
  codeHash: string;
  tokenVersion: number;
  pairedAt?: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredServeItem {
  lineId: string;
  productId?: string;
  name: string;
  quantity: number;
  unit: string;
  unitPrice?: number;
  costPrice?: number;
  gathered: boolean;
}

interface StoredServeOrder {
  id: string;
  orderNumber: string;
  senderName: string;
  customerLabel: string;
  destination: 'facturier' | 'livreur';
  courierOrCounterNote: string;
  rawRequestText: string;
  status: 'pending' | 'claimed' | 'prepared' | 'delivered';
  invoiceNumber?: string;
  saleId?: string;
  totalAmount?: number;
  currencyLabel?: string;
  claimedByDeviceId?: string;
  claimedByName?: string;
  preparedByName?: string;
  deliveredByName?: string;
  claimedAt?: string;
  preparedAt?: string;
  deliveredAt?: string;
  items: StoredServeItem[];
  createdAt: string;
  updatedAt: string;
}

interface StoredShop {
  shopId: string;
  companyName: string;
  sectorLabel: string;
  currency: string;
  devices: Record<string, StoredDevice>;
  orders: Record<string, StoredServeOrder>;
}

interface RelayStoreFile {
  shops: Record<string, StoredShop>;
}

interface ActorContext {
  type: 'manager' | 'collab';
  shopId: string;
  actorId: string;
  actorName: string;
  role: string;
  permissions: CollaboratorPermission[];
}

interface SseClient {
  id: string;
  shopId: string;
  actorType: 'manager' | 'collab';
  deviceId?: string;
  res: Response;
}

interface SseTicketEntry {
  actor: ActorContext;
  expiresAt: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'espo-serve-relay.json');

const SESSION_SECRET = getServerSecrets().sessionSecret;

function getFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
      };
      if (cfg.projectId) return cfg.projectId;
    }
  } catch {
    // Fallback below
  }
  return process.env.FIREBASE_PROJECT_ID || 'gen-lang-client-0432593350';
}

const FIREBASE_PROJECT_ID = getFirebaseProjectId();

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Impossible de récupérer les certificats Firebase.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
  cachedCerts = certs;
  certsExpiresAt = Date.now() + Math.max(60, maxAgeSec) * 1000;
  return certs;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export async function verifyFirebaseIdToken(
  token: string
): Promise<{ uid: string; email: string; name: string } | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (
      payload.iss !==
      `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`
    ) {
      return null;
    }
    if (
      !payload.sub ||
      !/^[a-zA-Z0-9_\-]+$/.test(payload.sub) ||
      payload.sub.length > 128
    ) {
      return null;
    }
    if (!payload.exp || payload.exp * 1000 <= Date.now()) return null;
    if (payload.email_verified !== true) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureBuf = decodeBase64Url(sigB64);
    const valid = verifier.verify(cert, signatureBuf);
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: payload.email || '',
      name: payload.name || payload.email || 'Gestionnaire',
    };
  } catch {
    return null;
  }
}

interface CollabTokenPayload {
  kind: 'collab';
  shopId: string;
  deviceId: string;
  tokenVersion: number;
  exp: number;
}

function signCollabToken(payload: CollabTokenPayload): string {
  const dataB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(dataB64)
    .digest('base64url');
  return `ec_${dataB64}.${sig}`;
}

function verifyCollabToken(token: string): CollabTokenPayload | null {
  try {
    if (!token.startsWith('ec_')) return null;
    const raw = token.slice(3);
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0) return null;
    const dataB64 = raw.slice(0, dotIdx);
    const sigB64 = raw.slice(dotIdx + 1);
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(dataB64)
      .digest('base64url');
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(dataB64, 'base64url').toString('utf8')
    ) as CollabTokenPayload;
    if (parsed.kind !== 'collab') return null;
    if (!parsed.exp || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function hashAccessCode(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 64).toString('hex');
}

function verifyAccessCode(code: string, salt: string, hashHex: string): boolean {
  const candidate = crypto.scryptSync(code, salt, 64);
  const stored = Buffer.from(hashHex, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function loadRelayStore(): RelayStoreFile {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(STORE_PATH, 'utf8')
      ) as Partial<RelayStoreFile>;
      if (parsed && typeof parsed.shops === 'object' && parsed.shops) {
        return { shops: parsed.shops };
      }
    }
  } catch {
    // Initialize clean store if unreadable
  }
  return { shops: {} };
}

function persistRelayStore(store: RelayStoreFile) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(store), 'utf8');
    fs.renameSync(tmpPath, STORE_PATH);
  } catch (err) {
    console.error('Relay store save error:', err);
  }
}

function sanitizePermissions(raw: unknown): CollaboratorPermission[] {
  if (!Array.isArray(raw)) return ['view_orders', 'claim_order', 'prepare_order'];
  const unique = new Set<CollaboratorPermission>();
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      ALLOWED_PERMISSIONS.includes(item as CollaboratorPermission)
    ) {
      unique.add(item as CollaboratorPermission);
    }
  }
  return Array.from(unique);
}

function publicDeviceView(d: StoredDevice) {
  return {
    id: d.id,
    label: d.label,
    role: d.role,
    permissions: d.permissions,
    active: d.active,
    pairingId: d.pairingId,
    pairedAt: d.pairedAt,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
  };
}

function sortedShopOrders(shop: StoredShop): StoredServeOrder[] {
  return Object.values(shop.orders).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
}

function normalizeCurrency(val: unknown): 'CDF' | 'USD' {
  const norm = String(val || '').trim().toUpperCase();
  if (norm === '$' || norm === 'USD') return 'USD';
  return 'CDF';
}

export function registerServeRelayRoutes(app: Express) {
  const store = loadRelayStore();
  const sseClients = new Map<string, SseClient>();
  const sseTickets = new Map<string, SseTicketEntry>();
  const failedAttempts = new Map<string, { count: number; resetAt: number }>();

  const ensureShop = (
    shopId: string,
    meta?: { companyName?: string; sectorLabel?: string; currency?: string }
  ): StoredShop => {
    if (!store.shops[shopId]) {
      store.shops[shopId] = {
        shopId,
        companyName: (meta?.companyName || 'Ma Boutique').slice(0, 150),
        sectorLabel: (meta?.sectorLabel || 'Commerce').slice(0, 120),
        currency: normalizeCurrency(meta?.currency),
        devices: {},
        orders: {},
      };
    } else if (meta) {
      if (meta.companyName) {
        store.shops[shopId].companyName = meta.companyName.slice(0, 150);
      }
      if (meta.sectorLabel) {
        store.shops[shopId].sectorLabel = meta.sectorLabel.slice(0, 120);
      }
      if (meta.currency) {
        store.shops[shopId].currency = normalizeCurrency(meta.currency);
      }
    }
    store.shops[shopId].currency = normalizeCurrency(store.shops[shopId].currency);
    return store.shops[shopId];
  };

  const broadcastToShop = (
    shopId: string,
    eventName: string,
    payload: unknown
  ) => {
    const serialized = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const [cid, client] of sseClients.entries()) {
      if (client.shopId === shopId) {
        try {
          client.res.write(serialized);
        } catch {
          sseClients.delete(cid);
        }
      }
    }
  };

  const extractBearer = (req: Request): string | null => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) return null;
    return authHeader.slice(7).trim() || null;
  };

  const resolveActor = async (req: Request): Promise<ActorContext | null> => {
    const token = extractBearer(req);
    if (!token) return null;

    if (token.startsWith('ec_')) {
      const payload = verifyCollabToken(token);
      if (!payload) return null;
      const shop = store.shops[payload.shopId];
      if (!shop) return null;
      const device = shop.devices[payload.deviceId];
      if (!device || !device.active) return null;
      if (device.tokenVersion !== payload.tokenVersion) return null;
      return {
        type: 'collab',
        shopId: payload.shopId,
        actorId: device.id,
        actorName: device.label,
        role: device.role,
        permissions: device.permissions,
      };
    }

    const mgr = await verifyFirebaseIdToken(token);
    if (!mgr) return null;
    registerOwnerIfAdmin(mgr.uid, mgr.email);
    const receiptHeader = String(req.headers['x-license-receipt'] || '').trim();
    if (receiptHeader) {
      restoreLicenseFromReceipt(mgr.uid, mgr.email, receiptHeader);
    }
    ensureShop(mgr.uid);
    return {
      type: 'manager',
      shopId: mgr.uid,
      actorId: mgr.uid,
      actorName: mgr.name,
      role: 'manager',
      permissions: [...ALLOWED_PERMISSIONS],
    };
  };

  const requireManager = async (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (!token || token.startsWith('ec_')) {
      res.status(401).json({ error: 'Authentification gestionnaire requise.' });
      return null;
    }
    const mgr = await verifyFirebaseIdToken(token);
    if (!mgr) {
      res.status(401).json({ error: 'Session Google invalide ou expirée.' });
      return null;
    }
    registerOwnerIfAdmin(mgr.uid, mgr.email);
    const receiptHeader = String(req.headers['x-license-receipt'] || '').trim();
    if (receiptHeader) {
      restoreLicenseFromReceipt(mgr.uid, mgr.email, receiptHeader);
    }
    return mgr;
  };

  // Periodic ping & ticket cleanup
  setInterval(() => {
    const now = Date.now();
    for (const [ticket, entry] of sseTickets.entries()) {
      if (entry.expiresAt <= now) sseTickets.delete(ticket);
    }
    for (const [cid, client] of sseClients.entries()) {
      try {
        client.res.write(': ping\n\n');
      } catch {
        sseClients.delete(cid);
      }
    }
  }, 25000);

  // Manager syncs shop metadata & restores collaborators/orders if server restarted
  app.post('/api/collab/sync-shop', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;

    const { companyName, sectorLabel, currency, orders } = req.body as {
      companyName?: string;
      sectorLabel?: string;
      currency?: string;
      orders?: StoredServeOrder[];
    };

    const shop = ensureShop(mgr.uid, { companyName, sectorLabel, currency });

    if (Array.isArray(orders)) {
      for (const ord of orders.slice(0, 100)) {
        if (!ord || typeof ord.id !== 'string' || !ord.orderNumber) continue;
        if (!shop.orders[ord.id]) {
          shop.orders[ord.id] = {
            ...ord,
            status:
              ord.status === 'claimed' ||
              ord.status === 'prepared' ||
              ord.status === 'delivered'
                ? ord.status
                : 'pending',
          };
        }
      }
    }

    persistRelayStore(store);
    res.json({
      shopId: shop.shopId,
      devices: Object.values(shop.devices).map(publicDeviceView),
      orders: sortedShopOrders(shop),
    });
  });

  // Manager lists configured collaborator phones
  app.get('/api/collab/devices', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;
    const shop = ensureShop(mgr.uid);
    res.json({
      devices: Object.values(shop.devices)
        .map(publicDeviceView)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    });
  });

  // Manager adds a new collaborator phone -> returns QR pairingId + one-time 6-digit code
  app.post('/api/collab/devices', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;
    if (!isShopLicensed(mgr.uid)) {
      res.status(403).json({
        error:
          'Activez d’abord votre clé Pro sur ce compte Google avant d’ajouter des téléphones connectés.',
      });
      return;
    }

    const { label, role, permissions, companyName, sectorLabel, currency } =
      req.body as {
        label?: string;
        role?: CollaboratorRole;
        permissions?: CollaboratorPermission[];
        companyName?: string;
        sectorLabel?: string;
        currency?: string;
      };

    const cleanLabel = String(label || '').trim().slice(0, 80);
    if (!cleanLabel) {
      res.status(400).json({ error: 'Nom du téléphone / collaborateur requis.' });
      return;
    }

    const cleanRole: CollaboratorRole = ALLOWED_ROLES.includes(
      role as CollaboratorRole
    )
      ? (role as CollaboratorRole)
      : 'chargeur';
    const cleanPerms = sanitizePermissions(permissions);

    const shop = ensureShop(mgr.uid, { companyName, sectorLabel, currency });
    const nowIso = new Date().toISOString();
    const deviceId = `dev-${crypto.randomBytes(6).toString('hex')}`;
    const pairingId = `pair-${crypto.randomBytes(8).toString('hex')}`;
    const accessCode = String(crypto.randomInt(100000, 1000000));
    const codeSalt = crypto.randomBytes(16).toString('hex');
    const codeHash = hashAccessCode(accessCode, codeSalt);

    const device: StoredDevice = {
      id: deviceId,
      shopId: mgr.uid,
      label: cleanLabel,
      role: cleanRole,
      permissions: cleanPerms,
      active: true,
      pairingId,
      codeSalt,
      codeHash,
      tokenVersion: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    shop.devices[deviceId] = device;
    persistRelayStore(store);

    res.status(201).json({
      device: publicDeviceView(device),
      accessCode,
    });
  });

  // Manager updates collaborator permissions or active flag
  app.patch('/api/collab/devices/:deviceId', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;

    const shop = ensureShop(mgr.uid);
    const device = shop.devices[req.params.deviceId];
    if (!device) {
      res.status(404).json({ error: 'Téléphone introuvable.' });
      return;
    }

    const { label, role, permissions, active } = req.body as {
      label?: string;
      role?: CollaboratorRole;
      permissions?: CollaboratorPermission[];
      active?: boolean;
    };

    if (typeof label === 'string' && label.trim()) {
      device.label = label.trim().slice(0, 80);
    }
    if (role && ALLOWED_ROLES.includes(role)) {
      device.role = role;
    }
    if (Array.isArray(permissions)) {
      device.permissions = sanitizePermissions(permissions);
    }
    if (typeof active === 'boolean') {
      device.active = active;
      if (!active) device.tokenVersion += 1;
    }
    device.updatedAt = new Date().toISOString();

    persistRelayStore(store);

    broadcastToShop(mgr.uid, 'device_updated', {
      device: publicDeviceView(device),
    });

    res.json({ device: publicDeviceView(device) });
  });

  // Manager regenerates pairing code for a device
  app.post('/api/collab/devices/:deviceId/regenerate-code', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;

    const shop = ensureShop(mgr.uid);
    const device = shop.devices[req.params.deviceId];
    if (!device) {
      res.status(404).json({ error: 'Téléphone introuvable.' });
      return;
    }

    const accessCode = String(crypto.randomInt(100000, 1000000));
    const codeSalt = crypto.randomBytes(16).toString('hex');
    device.codeSalt = codeSalt;
    device.codeHash = hashAccessCode(accessCode, codeSalt);
    device.tokenVersion += 1;
    device.active = true;
    device.updatedAt = new Date().toISOString();

    persistRelayStore(store);

    broadcastToShop(mgr.uid, 'device_updated', {
      device: publicDeviceView(device),
    });

    res.json({
      device: publicDeviceView(device),
      accessCode,
    });
  });

  // Manager deletes a collaborator phone
  app.delete('/api/collab/devices/:deviceId', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;

    const shop = ensureShop(mgr.uid);
    const device = shop.devices[req.params.deviceId];
    if (!device) {
      res.status(404).json({ error: 'Téléphone introuvable.' });
      return;
    }

    const deletedId = device.id;
    delete shop.devices[deletedId];
    persistRelayStore(store);

    broadcastToShop(mgr.uid, 'device_revoked', { deviceId: deletedId });
    res.json({ ok: true });
  });

  // Public pairing info lookup (only non-sensitive display metadata after QR scan)
  app.get('/api/collab/pairing-info', (req, res) => {
    const pair = String(req.query.pair || '').trim();
    const shopId = String(req.query.shop || '').trim();
    if (!pair || !shopId) {
      res.status(400).json({ error: 'QR invalide ou incomplet.' });
      return;
    }
    const shop = store.shops[shopId];
    if (!shop) {
      res.status(404).json({
        error: 'Boutique introuvable ou session serveur expirée. Demandez un nouveau QR au gestionnaire.',
      });
      return;
    }
    const device = Object.values(shop.devices).find((d) => d.pairingId === pair);
    if (!device) {
      res.status(404).json({ error: 'Ce QR n’est plus enregistré sur la boutique.' });
      return;
    }
    res.json({
      shopId: shop.shopId,
      companyName: shop.companyName,
      sectorLabel: shop.sectorLabel,
      label: device.label,
      role: device.role,
      permissions: device.permissions,
      active: device.active,
      shopLicensed: isShopLicensed(shop.shopId),
    });
  });

  // Collaborator submits 6-digit code generated by main manager -> receives Bearer token
  app.post('/api/collab/verify', (req, res) => {
    const { pairingId, shopId, code } = req.body as {
      pairingId?: string;
      shopId?: string;
      code?: string;
    };

    const pair = String(pairingId || '').trim();
    const sid = String(shopId || '').trim();
    const cleanCode = String(code || '').trim();

    if (!pair || !sid || !cleanCode) {
      res.status(400).json({ error: 'Code d’accès ou identifiant QR manquant.' });
      return;
    }

    const rateKey = `${pair}:${req.ip || 'ip'}`;
    const rate = failedAttempts.get(rateKey);
    if (rate && rate.resetAt > Date.now() && rate.count >= 8) {
      res.status(429).json({
        error: 'Trop de tentatives incorrectes. Réessayez dans quelques minutes.',
      });
      return;
    }

    const shop = store.shops[sid];
    const device = shop
      ? Object.values(shop.devices).find((d) => d.pairingId === pair)
      : undefined;

    if (!shop || !device || !device.active) {
      res.status(403).json({
        error: 'Téléphone non autorisé ou désactivé par le gestionnaire principal.',
      });
      return;
    }

    if (!isShopLicensed(shop.shopId)) {
      res.status(403).json({
        error:
          'La licence du compte Google principal n’est pas active. Le gestionnaire doit activer sa clé unique d’abord.',
      });
      return;
    }

    if (!verifyAccessCode(cleanCode, device.codeSalt, device.codeHash)) {
      const nextCount = rate && rate.resetAt > Date.now() ? rate.count + 1 : 1;
      failedAttempts.set(rateKey, {
        count: nextCount,
        resetAt: Date.now() + 5 * 60 * 1000,
      });
      res.status(401).json({ error: 'Code incorrect. Vérifiez le code du gestionnaire.' });
      return;
    }

    failedAttempts.delete(rateKey);
    const nowIso = new Date().toISOString();
    device.pairedAt = nowIso;
    device.updatedAt = nowIso;
    persistRelayStore(store);

    const token = signCollabToken({
      kind: 'collab',
      shopId: shop.shopId,
      deviceId: device.id,
      tokenVersion: device.tokenVersion,
      exp: Date.now() + 24 * 60 * 60 * 1000,
    });

    broadcastToShop(shop.shopId, 'device_updated', {
      device: publicDeviceView(device),
    });

    res.json({
      token,
      session: {
        token,
        shopId: shop.shopId,
        companyName: shop.companyName,
        sectorLabel: shop.sectorLabel,
        currency: shop.currency,
        deviceId: device.id,
        label: device.label,
        role: device.role,
        permissions: device.permissions,
      },
    });
  });

  // Short-lived single-use SSE ticket (keeps tokens out of URL query strings)
  app.post('/api/serve/sse-ticket', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Session expirée ou non autorisée.' });
      return;
    }
    const ticket = crypto.randomBytes(24).toString('hex');
    sseTickets.set(ticket, {
      actor,
      expiresAt: Date.now() + 30000,
    });
    res.json({ ticket });
  });

  // Real-time SSE stream for manager & connected collaborator phones
  app.get('/api/serve/stream', (req, res) => {
    const ticket = String(req.query.ticket || '').trim();
    const entry = sseTickets.get(ticket);
    if (!entry || entry.expiresAt <= Date.now()) {
      res.status(401).json({ error: 'Ticket temps réel invalide ou expiré.' });
      return;
    }
    sseTickets.delete(ticket);

    const { actor } = entry;
    const shop = ensureShop(actor.shopId);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const clientId = crypto.randomUUID();
    sseClients.set(clientId, {
      id: clientId,
      shopId: actor.shopId,
      actorType: actor.type,
      deviceId: actor.type === 'collab' ? actor.actorId : undefined,
      res,
    });

    res.write(
      `event: snapshot\ndata: ${JSON.stringify({
        orders: sortedShopOrders(shop),
      })}\n\n`
    );

    req.on('close', () => {
      sseClients.delete(clientId);
    });
  });

  // Fetch current orders (also usable as fallback polling)
  app.get('/api/serve/orders', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (actor.type === 'collab' && !actor.permissions.includes('view_orders')) {
      res.status(403).json({
        error: 'Votre téléphone n’est pas autorisé à consulter les commandes.',
      });
      return;
    }
    const shop = ensureShop(actor.shopId);
    res.json({
      orders: sortedShopOrders(shop),
      permissions: actor.permissions,
    });
  });

  // Create/dispatch a new SERVIR order or invoice to all connected phones
  app.post('/api/serve/orders', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (actor.type === 'collab' && !actor.permissions.includes('send_order')) {
      res.status(403).json({
        error: 'Vous n’êtes pas autorisé à envoyer des commandes.',
      });
      return;
    }

    const body = req.body as Partial<StoredServeOrder>;
    const shop = ensureShop(actor.shopId);
    const nowIso = new Date().toISOString();
    const orderId =
      typeof body.id === 'string' && /^[a-zA-Z0-9_\-]+$/.test(body.id)
        ? body.id.slice(0, 80)
        : `srv-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;

    const items = Array.isArray(body.items)
      ? body.items.slice(0, 50).map((it, idx) => ({
          lineId: String(it.lineId || `line-${idx}-${Date.now()}`),
          productId: it.productId ? String(it.productId) : undefined,
          name: String(it.name || 'Article').slice(0, 120),
          quantity: Math.max(0.01, Number(it.quantity) || 1),
          unit: String(it.unit || 'pièce').slice(0, 40),
          unitPrice:
            typeof it.unitPrice === 'number' ? it.unitPrice : undefined,
          costPrice:
            typeof it.costPrice === 'number' ? it.costPrice : undefined,
          gathered: Boolean(it.gathered),
        }))
      : [];

    if (items.length === 0) {
      res.status(400).json({ error: 'La commande doit contenir au moins un article.' });
      return;
    }

    const order: StoredServeOrder = {
      id: orderId,
      orderNumber: String(body.orderNumber || `SRV-${Date.now()}`).slice(0, 40),
      senderName: String(body.senderName || actor.actorName).slice(0, 100),
      customerLabel: String(body.customerLabel || 'Client comptoir').slice(0, 120),
      destination: body.destination === 'livreur' ? 'livreur' : 'facturier',
      courierOrCounterNote: String(body.courierOrCounterNote || '').slice(0, 250),
      rawRequestText: String(body.rawRequestText || '').slice(0, 1000),
      status: 'pending',
      invoiceNumber: body.invoiceNumber
        ? String(body.invoiceNumber).slice(0, 40)
        : undefined,
      saleId: body.saleId ? String(body.saleId).slice(0, 80) : undefined,
      totalAmount:
        typeof body.totalAmount === 'number' && body.totalAmount >= 0
          ? body.totalAmount
          : undefined,
      currencyLabel: body.currencyLabel
        ? normalizeCurrency(body.currencyLabel)
        : undefined,
      items,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    shop.orders[order.id] = order;
    persistRelayStore(store);

    broadcastToShop(actor.shopId, 'order_created', { order });
    res.status(201).json({ order });
  });

  // Exclusive claim: one phone clicks "Reçu" -> disappears on all other phones
  app.post('/api/serve/orders/:orderId/claim', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (actor.type === 'collab' && !actor.permissions.includes('claim_order')) {
      res.status(403).json({
        error: 'Vous n’êtes pas autorisé à accepter (« Reçu ») une commande.',
      });
      return;
    }

    const shop = ensureShop(actor.shopId);
    const order = shop.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.status !== 'pending' || order.claimedByDeviceId) {
      res.status(409).json({
        error: `Commande déjà prise par ${order.claimedByName || 'un autre collaborateur'}.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    order.status = 'claimed';
    order.claimedByDeviceId = actor.actorId;
    order.claimedByName = actor.actorName;
    order.claimedAt = nowIso;
    order.updatedAt = nowIso;

    persistRelayStore(store);
    broadcastToShop(actor.shopId, 'order_updated', { order });
    res.json({ order });
  });

  // Toggle gathered state on a single item line while preparing
  app.post('/api/serve/orders/:orderId/toggle-item', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (actor.type === 'collab' && !actor.permissions.includes('prepare_order')) {
      res.status(403).json({
        error: 'Vous n’êtes pas autorisé à préparer les articles.',
      });
      return;
    }

    const shop = ensureShop(actor.shopId);
    const order = shop.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.status === 'delivered') {
      res.status(400).json({ error: 'Commande déjà livrée.' });
      return;
    }
    if (
      order.claimedByDeviceId &&
      actor.type === 'collab' &&
      order.claimedByDeviceId !== actor.actorId
    ) {
      res.status(403).json({
        error: `Commande réservée à ${order.claimedByName || 'un autre chargeur'}.`,
      });
      return;
    }

    const { lineId } = req.body as { lineId?: string };
    order.items = order.items.map((it) =>
      it.lineId === lineId ? { ...it, gathered: !it.gathered } : it
    );
    order.updatedAt = new Date().toISOString();

    persistRelayStore(store);
    broadcastToShop(actor.shopId, 'order_updated', { order });
    res.json({ order });
  });

  // Chargeur marks order "Préparé"
  app.post('/api/serve/orders/:orderId/prepare', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (actor.type === 'collab' && !actor.permissions.includes('prepare_order')) {
      res.status(403).json({
        error: 'Vous n’êtes pas autorisé à valider « Préparé ».',
      });
      return;
    }

    const shop = ensureShop(actor.shopId);
    const order = shop.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.status === 'delivered') {
      res.status(400).json({ error: 'Commande déjà livrée.' });
      return;
    }
    if (
      order.claimedByDeviceId &&
      actor.type === 'collab' &&
      order.claimedByDeviceId !== actor.actorId
    ) {
      res.status(403).json({
        error: `Commande prise en charge par ${order.claimedByName || 'un autre téléphone'}.`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    order.status = 'prepared';
    if (!order.claimedByDeviceId) {
      order.claimedByDeviceId = actor.actorId;
      order.claimedByName = actor.actorName;
      order.claimedAt = nowIso;
    }
    order.preparedByName = actor.actorName;
    order.preparedAt = nowIso;
    order.updatedAt = nowIso;
    order.items = order.items.map((it) => ({ ...it, gathered: true }));

    persistRelayStore(store);
    broadcastToShop(actor.shopId, 'order_updated', { order });
    res.json({ order });
  });

  // Livreur (or authorized phone / manager) checks "Livré"
  app.post('/api/serve/orders/:orderId/deliver', async (req, res) => {
    const actor = await resolveActor(req);
    if (!actor) {
      res.status(401).json({ error: 'Non autorisé.' });
      return;
    }
    if (actor.type === 'collab' && !actor.permissions.includes('deliver_order')) {
      res.status(403).json({
        error: 'Vous n’êtes pas autorisé à cocher « Livré ».',
      });
      return;
    }

    const shop = ensureShop(actor.shopId);
    const order = shop.orders[req.params.orderId];
    if (!order) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (order.status === 'delivered') {
      res.status(400).json({ error: 'Cette commande est déjà cochée livrée.' });
      return;
    }

    const nowIso = new Date().toISOString();
    order.status = 'delivered';
    order.deliveredByName = actor.actorName;
    order.deliveredAt = nowIso;
    order.updatedAt = nowIso;

    persistRelayStore(store);
    broadcastToShop(actor.shopId, 'order_updated', { order });
    res.json({ order });
  });

  // Manager deletes a SERVIR order
  app.delete('/api/serve/orders/:orderId', async (req, res) => {
    const mgr = await requireManager(req, res);
    if (!mgr) return;

    const shop = ensureShop(mgr.uid);
    const id = req.params.orderId;
    if (!shop.orders[id]) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    delete shop.orders[id];
    persistRelayStore(store);
    broadcastToShop(mgr.uid, 'order_deleted', { orderId: id });
    res.json({ ok: true });
  });
}
