import crypto from 'crypto';
import type { Express, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { verifyFirebaseIdToken } from './serverRelay';
import { getServerSecrets } from './serverSecrets';
import {
  maskEmailAddress,
  validateLicenseKeyInput,
} from './src/utils/licenseValidation';

export type LicenseProvider =
  | 'whatsapp_manual'
  | 'mobile_money_api'
  | 'owner_admin';

interface ActivatedUserRecord {
  uid: string;
  email: string;
  keyHash: string;
  keyMasked: string;
  provider: LicenseProvider;
  activatedAt: string;
  signedReceipt: string;
}

interface UsedKeyRecord {
  uid: string;
  email: string;
  activatedAt: string;
  provider: LicenseProvider;
}

interface LicenseStateFile {
  activatedUsers: Record<string, ActivatedUserRecord>;
  usedKeyHashes: Record<string, UsedKeyRecord>;
}

interface SignedLicenseReceiptPayload {
  kind: 'espo_license_v1';
  uid: string;
  keyHash: string;
  keyMasked: string;
  provider: LicenseProvider;
  activatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const HASHES_PATH = path.join(DATA_DIR, 'license-hashes.txt');
const STATE_PATH = path.join(DATA_DIR, 'espo-licenses-state.json');

const WHATSAPP_DISPLAY = '0851797375';
const WHATSAPP_INTL = '243851797375';
const OWNER_ADMIN_EMAIL = (
  process.env.OWNER_ADMIN_EMAIL || 'managerespo1@gmail.com'
)
  .trim()
  .toLowerCase();

const LICENSE_SIGNING_SECRET = getServerSecrets().licenseSigningSecret;

function loadValidKeyHashSet(): Set<string> {
  const set = new Set<string>();
  try {
    if (!fs.existsSync(HASHES_PATH)) {
      console.warn('License hash registry not found at', HASHES_PATH);
      return set;
    }
    const lines = fs.readFileSync(HASHES_PATH, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const h = line.trim().toLowerCase();
      if (/^[a-f0-9]{64}$/.test(h)) {
        set.add(h);
      }
    }
  } catch (err) {
    console.error('Failed to load license hashes:', err);
  }
  return set;
}

function loadLicenseState(): LicenseStateFile {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(STATE_PATH, 'utf8')
      ) as Partial<LicenseStateFile>;
      return {
        activatedUsers:
          parsed.activatedUsers && typeof parsed.activatedUsers === 'object'
            ? parsed.activatedUsers
            : {},
        usedKeyHashes:
          parsed.usedKeyHashes && typeof parsed.usedKeyHashes === 'object'
            ? parsed.usedKeyHashes
            : {},
      };
    }
  } catch {
    // Fallback to clean state
  }
  return { activatedUsers: {}, usedKeyHashes: {} };
}

function persistLicenseState(state: LicenseStateFile) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${STATE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), 'utf8');
    fs.renameSync(tmp, STATE_PATH);
  } catch (err) {
    console.error('License state save error:', err);
  }
}

function hashLicenseKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
}

function maskLicenseKey(rawKey: string): string {
  const clean = rawKey.trim();
  if (clean.length <= 8) return '••••••••';
  return `${clean.slice(0, 4)}••••••••••••${clean.slice(-3)}`;
}

function signLicenseReceipt(payload: SignedLicenseReceiptPayload): string {
  const dataB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString(
    'base64url'
  );
  const sig = crypto
    .createHmac('sha256', LICENSE_SIGNING_SECRET)
    .update(dataB64)
    .digest('base64url');
  return `ecl_${dataB64}.${sig}`;
}

function verifyLicenseReceipt(
  receipt: string,
  expectedUid: string
): SignedLicenseReceiptPayload | null {
  try {
    if (!receipt.startsWith('ecl_')) return null;
    const raw = receipt.slice(4);
    const dotIdx = raw.indexOf('.');
    if (dotIdx <= 0) return null;
    const dataB64 = raw.slice(0, dotIdx);
    const sigB64 = raw.slice(dotIdx + 1);

    const expectedSig = crypto
      .createHmac('sha256', LICENSE_SIGNING_SECRET)
      .update(dataB64)
      .digest('base64url');
    const a = Buffer.from(sigB64);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

    const parsed = JSON.parse(
      Buffer.from(dataB64, 'base64url').toString('utf8')
    ) as SignedLicenseReceiptPayload;
    if (parsed.kind !== 'espo_license_v1') return null;
    if (parsed.uid !== expectedUid) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

const sharedValidHashSet = loadValidKeyHashSet();
const sharedLicenseState = loadLicenseState();
const ownerBypassUids = new Set<string>();

export function registerOwnerIfAdmin(uid: string, email: string): boolean {
  if (!uid || !email) return false;
  if (email.trim().toLowerCase() !== OWNER_ADMIN_EMAIL) return false;
  ownerBypassUids.add(uid);
  if (!sharedLicenseState.activatedUsers[uid]) {
    const activatedAt = new Date().toISOString();
    const keyHash = crypto
      .createHash('sha256')
      .update(`owner_admin:${uid}:${OWNER_ADMIN_EMAIL}`)
      .digest('hex');
    const keyMasked = 'PROPRIÉTAIRE (Sans clé)';
    const provider: LicenseProvider = 'owner_admin';
    const signedReceipt = signLicenseReceipt({
      kind: 'espo_license_v1',
      uid,
      keyHash,
      keyMasked,
      provider,
      activatedAt,
    });
    sharedLicenseState.activatedUsers[uid] = {
      uid,
      email,
      keyHash,
      keyMasked,
      provider,
      activatedAt,
      signedReceipt,
    };
    persistLicenseState(sharedLicenseState);
  }
  return true;
}

export function isShopLicensed(shopId: string): boolean {
  if (!shopId) return false;
  return (
    ownerBypassUids.has(shopId) ||
    Boolean(sharedLicenseState.activatedUsers[shopId])
  );
}

export function restoreLicenseFromReceipt(
  uid: string,
  email: string,
  receipt: string
): boolean {
  if (!uid || !receipt) return false;
  if (registerOwnerIfAdmin(uid, email)) return true;
  if (sharedLicenseState.activatedUsers[uid]) return true;
  const verifiedReceipt = verifyLicenseReceipt(receipt.trim(), uid);
  if (
    verifiedReceipt &&
    sharedValidHashSet.has(verifiedReceipt.keyHash) &&
    (!sharedLicenseState.usedKeyHashes[verifiedReceipt.keyHash] ||
      sharedLicenseState.usedKeyHashes[verifiedReceipt.keyHash].uid === uid)
  ) {
    sharedLicenseState.activatedUsers[uid] = {
      uid,
      email,
      keyHash: verifiedReceipt.keyHash,
      keyMasked: verifiedReceipt.keyMasked,
      provider: verifiedReceipt.provider,
      activatedAt: verifiedReceipt.activatedAt,
      signedReceipt: receipt.trim(),
    };
    sharedLicenseState.usedKeyHashes[verifiedReceipt.keyHash] = {
      uid,
      email,
      activatedAt: verifiedReceipt.activatedAt,
      provider: verifiedReceipt.provider,
    };
    persistLicenseState(sharedLicenseState);
    return true;
  }
  return false;
}

export function registerLicenseRoutes(app: Express) {
  const validHashSet = sharedValidHashSet;
  const state = sharedLicenseState;
  const failedAttempts = new Map<
    string,
    { count: number; resetAt: number }
  >();

  const isMobileMoneyConfigured = () =>
    Boolean(
      process.env.MOBILE_MONEY_API_URL && process.env.MOBILE_MONEY_API_KEY
    );

  const isOwnerUser = (email: string) =>
    email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;

  // Check license activation status for the signed-in Google merchant
  app.get('/api/license/status', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentification Google requise.' });
      return;
    }

    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      res.status(401).json({ error: 'Session Google invalide.' });
      return;
    }

    const isOwner = isOwnerUser(user.email);
    if (isOwner) {
      registerOwnerIfAdmin(user.uid, user.email);
      const ownerRecord = state.activatedUsers[user.uid];
      res.json({
        activated: true,
        isOwnerBypass: true,
        keyHash: ownerRecord?.keyHash,
        keyMasked: 'PROPRIÉTAIRE (Sans clé)',
        activatedAt: ownerRecord?.activatedAt || new Date().toISOString(),
        provider: 'owner_admin',
        signedReceipt: ownerRecord?.signedReceipt,
        boundEmail: user.email,
        whatsappNumber: WHATSAPP_DISPLAY,
        whatsappIntl: WHATSAPP_INTL,
        mobileMoneyReady: isMobileMoneyConfigured(),
      });
      return;
    }

    const existing = state.activatedUsers[user.uid];
    if (existing) {
      res.json({
        activated: true,
        keyHash: existing.keyHash,
        keyMasked: existing.keyMasked,
        activatedAt: existing.activatedAt,
        provider: existing.provider,
        signedReceipt: existing.signedReceipt,
        boundEmail: user.email,
        whatsappNumber: WHATSAPP_DISPLAY,
        whatsappIntl: WHATSAPP_INTL,
        mobileMoneyReady: isMobileMoneyConfigured(),
      });
      return;
    }

    // Optional cryptographic receipt check if persisted in Firestore/client
    const receiptHeader = String(req.headers['x-license-receipt'] || '').trim();
    if (receiptHeader && restoreLicenseFromReceipt(user.uid, user.email, receiptHeader)) {
      const restored = state.activatedUsers[user.uid];
      res.json({
        activated: true,
        keyHash: restored.keyHash,
        keyMasked: restored.keyMasked,
        activatedAt: restored.activatedAt,
        provider: restored.provider,
        signedReceipt: restored.signedReceipt,
        boundEmail: user.email,
        whatsappNumber: WHATSAPP_DISPLAY,
        whatsappIntl: WHATSAPP_INTL,
        mobileMoneyReady: isMobileMoneyConfigured(),
      });
      return;
    }

    res.json({
      activated: false,
      whatsappNumber: WHATSAPP_DISPLAY,
      whatsappIntl: WHATSAPP_INTL,
      mobileMoneyReady: isMobileMoneyConfigured(),
    });
  });

  // Activate a merchant Google account with a single unique key (shared with all its connected phones)
  app.post('/api/license/activate', async (req: Request, res: Response) => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentification Google requise.' });
      return;
    }

    const user = await verifyFirebaseIdToken(token);
    if (!user) {
      res.status(401).json({ error: 'Session Google invalide.' });
      return;
    }

    // Rate-limit brute force attempts per UID
    const now = Date.now();
    const attempt = failedAttempts.get(user.uid);
    if (attempt && attempt.resetAt > now && attempt.count >= 12) {
      res.status(429).json({
        error:
          'Trop de tentatives. Patientez quelques minutes ou contactez le 0851797375 sur WhatsApp.',
      });
      return;
    }

    const body = req.body as { key?: unknown } | undefined;
    const validation = validateLicenseKeyInput(body?.key);
    if (!validation.valid) {
      res.status(400).json({
        code: 'INVALID_OR_FAKE_KEY',
        error:
          validation.reason ||
          'Faux remplissage ou caractères interdits refusés.',
      });
      return;
    }

    const cleanKey = validation.sanitized;

    if (validHashSet.size === 0) {
      res.status(503).json({
        error:
          'Registre des clés indisponible sur le serveur. Contactez le support WhatsApp 0851797375.',
      });
      return;
    }

    const keyHash = hashLicenseKey(cleanKey);
    if (!validHashSet.has(keyHash)) {
      const nextCount =
        attempt && attempt.resetAt > now ? attempt.count + 1 : 1;
      failedAttempts.set(user.uid, {
        count: nextCount,
        resetAt: now + 10 * 60 * 1000,
      });
      res.status(403).json({
        error:
          'Clé d’activation non reconnue (vérifiez majuscules, minuscules, chiffres et symboles). Contactez le 0851797375 sur WhatsApp.',
      });
      return;
    }

    // Enforce 1 key = 1 Google account exclusively
    const alreadyClaimed = state.usedKeyHashes[keyHash];
    if (alreadyClaimed && alreadyClaimed.uid !== user.uid) {
      const boundEmailMasked = maskEmailAddress(alreadyClaimed.email);
      res.status(409).json({
        code: 'KEY_BOUND_TO_OTHER_GOOGLE',
        boundEmailMasked,
        error: `Cette clé est déjà liée exclusivement au compte Google ${boundEmailMasked}. Connectez-vous avec le compte Google associé à cette clé.`,
      });
      return;
    }

    // Enforce 1 Google account = 1 single key (shared across its connected phones)
    const existingForUser = state.activatedUsers[user.uid];
    if (existingForUser && existingForUser.keyHash !== keyHash) {
      res.status(409).json({
        code: 'ACCOUNT_ALREADY_HAS_KEY',
        error: `Ce compte Google (${maskEmailAddress(user.email)}) possède déjà une clé active (${existingForUser.keyMasked}) partagée avec ses téléphones connectés.`,
      });
      return;
    }

    failedAttempts.delete(user.uid);

    const activatedAt =
      existingForUser?.activatedAt || new Date().toISOString();
    const keyMasked = maskLicenseKey(cleanKey);
    const provider: LicenseProvider = 'whatsapp_manual';

    const receiptPayload: SignedLicenseReceiptPayload = {
      kind: 'espo_license_v1',
      uid: user.uid,
      keyHash,
      keyMasked,
      provider,
      activatedAt,
    };
    const signedReceipt = signLicenseReceipt(receiptPayload);

    state.usedKeyHashes[keyHash] = {
      uid: user.uid,
      email: user.email,
      activatedAt,
      provider,
    };
    state.activatedUsers[user.uid] = {
      uid: user.uid,
      email: user.email,
      keyHash,
      keyMasked,
      provider,
      activatedAt,
      signedReceipt,
    };
    persistLicenseState(state);

    res.json({
      activated: true,
      keyHash,
      keyMasked,
      activatedAt,
      provider,
      signedReceipt,
      boundEmail: user.email,
    });
  });

  // Foundation endpoint for upcoming Mobile Money API automatic payment & key delivery
  app.post(
    '/api/license/mobile-money/initiate',
    async (req: Request, res: Response) => {
      const token = extractBearer(req);
      if (!token) {
        res.status(401).json({ error: 'Authentification Google requise.' });
        return;
      }
      const user = await verifyFirebaseIdToken(token);
      if (!user) {
        res.status(401).json({ error: 'Session Google invalide.' });
        return;
      }

      if (!isMobileMoneyConfigured()) {
        res.status(501).json({
          code: 'MOBILE_MONEY_COMING_SOON',
          error:
            'Le paiement automatique par Mobile Money sera bientôt activé via API. Pour activer immédiatement votre licence, contactez le 0851797375 sur WhatsApp.',
          whatsappNumber: WHATSAPP_DISPLAY,
        });
        return;
      }

      res.status(501).json({
        code: 'MOBILE_MONEY_PROVIDER_PENDING',
        error:
          'Passerelle Mobile Money en attente de finalisation. Contactez le 0851797375 sur WhatsApp.',
      });
    }
  );

  // Webhook foundation for future Mobile Money automatic key activation
  app.post('/api/license/mobile-money/webhook', (req: Request, res: Response) => {
    const webhookSecret = process.env.MOBILE_MONEY_WEBHOOK_SECRET || '';
    if (!webhookSecret) {
      res.status(503).json({
        error: 'Webhook Mobile Money non configuré.',
      });
      return;
    }

    const signature = String(req.headers['x-mobile-money-signature'] || '');
    const a = Buffer.from(signature);
    const b = Buffer.from(webhookSecret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Signature webhook invalide.' });
      return;
    }

    res.json({ received: true });
  });
}
