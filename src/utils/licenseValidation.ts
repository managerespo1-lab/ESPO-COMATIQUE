export interface LicenseValidationResult {
  valid: boolean;
  sanitized: string;
  reason?: string;
}

export const OWNER_ADMIN_EMAIL = 'managerespo1@gmail.com';

export function isOwnerAdminEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export const DISALLOWED_KEY_CHARS_RE = /[<>{}();`'"\\/]/;

const SCRIPT_INJECTION_RE =
  /(javascript:|data:|vbscript:|<\/?\s*script|onerror\s*=|onload\s*=|onclick\s*=|onfocus\s*=|onmouseover\s*=|\beval\b|\balert\b|\bconfirm\s*\(|\bprompt\s*\(|\bdocument\.|\bwindow\.|\bfetch\s*\(|\bimport\s*\(|\brequire\s*\(|__proto__|constructor|prototype|\bselect\b.*\bfrom\b|\bunion\b.*\bselect\b|\bdrop\b.*\btable\b)/i;

// Exact 20-character high-entropy solid key (digits + uppercase + lowercase + safe symbols)
const LICENSE_EXACT_RE = /^[A-Za-z0-9!@#$%^&*+\-=?~]{20}$/;

const FAKE_BLOCK_PATTERNS = [
  '000000',
  '111111',
  '123456',
  '654321',
  'AAAAAA',
  'XXXXXX',
  'TESTTEST',
  'DEMODEMO',
  'FAKEFAKE',
  'ADMIN',
  'PASSWORD',
  'QWERTY',
  'AZERTY',
];

export function stripDangerousCharacters(input: string): string {
  return input
    .replace(/[\u200B-\u200D\uFEFF\u0000-\u001F\u007F]/g, '')
    .replace(/[<>{}();`'"\\/]/g, '');
}

export function validateLicenseKeyInput(
  rawInput: unknown
): LicenseValidationResult {
  if (typeof rawInput !== 'string') {
    return {
      valid: false,
      sanitized: '',
      reason: 'Format invalide refusé.',
    };
  }

  const trimmed = rawInput
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/^[\s\u00A0]+|[\s\u00A0]+$/g, '');
  if (!trimmed) {
    return {
      valid: false,
      sanitized: '',
      reason: 'Veuillez saisir votre clé officielle de 20 caractères.',
    };
  }

  if (
    DISALLOWED_KEY_CHARS_RE.test(trimmed) ||
    SCRIPT_INJECTION_RE.test(trimmed) ||
    /[\r\n\t\0\s]/.test(trimmed)
  ) {
    return {
      valid: false,
      sanitized: '',
      reason:
        'Saisie refusée : code JavaScript, balises, espaces ou caractères interdits détectés.',
    };
  }

  if (!LICENSE_EXACT_RE.test(trimmed)) {
    return {
      valid: false,
      sanitized: '',
      reason:
        'Faux remplissage ou longueur invalide refusé : la clé officielle doit contenir exactement 20 caractères (chiffres, lettres et symboles).',
    };
  }

  const upper = trimmed.toUpperCase();
  if (FAKE_BLOCK_PATTERNS.some((fake) => upper.includes(fake))) {
    return {
      valid: false,
      sanitized: '',
      reason:
        'Faux remplissage détecté et refusé. Utilisez uniquement une clé officielle authentique.',
    };
  }

  const digitCount = (trimmed.match(/[0-9]/g) || []).length;
  const upperCount = (trimmed.match(/[A-Z]/g) || []).length;
  const lowerCount = (trimmed.match(/[a-z]/g) || []).length;
  const symbolCount = (trimmed.match(/[!@#$%^&*+\-=?~]/g) || []).length;
  const distinctCount = new Set(trimmed.split('')).size;

  if (
    digitCount < 2 ||
    upperCount < 2 ||
    lowerCount < 2 ||
    symbolCount < 2 ||
    distinctCount < 8
  ) {
    return {
      valid: false,
      sanitized: '',
      reason:
        'Faux remplissage refusé : la clé de 20 caractères doit combiner solidement chiffres, majuscules, minuscules et symboles.',
    };
  }

  return {
    valid: true,
    sanitized: trimmed,
  };
}

export async function sha256HexClient(input: string): Promise<string> {
  const enc = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || '').trim();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 1) return '***';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}
