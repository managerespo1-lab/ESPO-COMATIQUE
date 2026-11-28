import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

interface PersistedSecrets {
  licenseSigningSecret: string;
  sessionSecret: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SECRETS_PATH = path.join(DATA_DIR, '.server-secrets.json');

let cachedSecrets: PersistedSecrets | null = null;

export function getServerSecrets(): PersistedSecrets {
  if (cachedSecrets) return cachedSecrets;

  let stored: Partial<PersistedSecrets> = {};
  try {
    if (fs.existsSync(SECRETS_PATH)) {
      stored = JSON.parse(
        fs.readFileSync(SECRETS_PATH, 'utf8')
      ) as Partial<PersistedSecrets>;
    }
  } catch {
    stored = {};
  }

  const envLicense = process.env.LICENSE_SIGNING_SECRET;
  const envSession = process.env.SESSION_SECRET;

  const licenseSigningSecret =
    envLicense && envLicense.length >= 16
      ? envLicense
      : typeof stored.licenseSigningSecret === 'string' &&
          stored.licenseSigningSecret.length >= 32
        ? stored.licenseSigningSecret
        : crypto.randomBytes(32).toString('hex');

  const sessionSecret =
    envSession && envSession.length >= 16
      ? envSession
      : typeof stored.sessionSecret === 'string' &&
          stored.sessionSecret.length >= 32
        ? stored.sessionSecret
        : crypto.randomBytes(32).toString('hex');

  if (
    stored.licenseSigningSecret !== licenseSigningSecret ||
    stored.sessionSecret !== sessionSecret
  ) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${SECRETS_PATH}.tmp`;
      fs.writeFileSync(
        tmp,
        JSON.stringify({ licenseSigningSecret, sessionSecret }),
        { encoding: 'utf8', mode: 0o600 }
      );
      fs.renameSync(tmp, SECRETS_PATH);
    } catch {
      // Non-fatal in read-only filesystems
    }
  }

  cachedSecrets = { licenseSigningSecret, sessionSecret };
  return cachedSecrets;
}
