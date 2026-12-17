const encoder = new TextEncoder();
const decoder = new TextDecoder();
const encoderLabel = (value) => encoder.encode(value);
const toBase64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const fromBase64Url = (value) => {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
};

async function deriveKeys(env) {
  const encoded = env.EMAIL_VAULT_KEY;
  if (typeof encoded !== 'string' || !encoded.trim()) throw new Error('email_vault_not_configured');
  const raw = encoderLabel(encoded.trim());
  // Use a password-manager-generated random secret (at least 32 bytes); HKDF
  // derives separate encryption and lookup keys from this root value.
  if (raw.byteLength < 32) throw new Error('email_vault_key_invalid');
  const root = await crypto.subtle.importKey('raw', raw, 'HKDF', false, ['deriveKey']);
  const salt = encoderLabel('ta-te-email-vault-v1');
  const encryptionKey = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: encoderLabel('ta-te/email-encryption/v1') },
    root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
  const lookupKey = await crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt, info: encoderLabel('ta-te/email-lookup/v1') },
    root, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign'],
  );
  return { encryptionKey, lookupKey };
}

export function normalizeEmail(value) {
  return String(value ?? '').trim().toLowerCase();
}

export async function emailLookupHash(env, value) {
  const email = normalizeEmail(value);
  if (!email) return null;
  const { lookupKey } = await deriveKeys(env);
  const signature = await crypto.subtle.sign('HMAC', lookupKey, encoderLabel(email));
  return toBase64Url(new Uint8Array(signature));
}

export async function encryptEmail(env, value, context) {
  const email = normalizeEmail(value);
  if (!email) return null;
  const { encryptionKey } = await deriveKeys(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const additionalData = encoderLabel('ta-te-email:v1:' + String(context));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
    encryptionKey,
    encoderLabel(email),
  );
  return 'v1.' + toBase64Url(iv) + '.' + toBase64Url(new Uint8Array(ciphertext));
}

export async function decryptEmail(env, value, context) {
  if (!value) return null;
  const parts = String(value).split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') throw new Error('email_ciphertext_invalid');
  const iv = fromBase64Url(parts[1]);
  const ciphertext = fromBase64Url(parts[2]);
  if (iv.byteLength !== 12 || ciphertext.byteLength < 16) throw new Error('email_ciphertext_invalid');
  const { encryptionKey } = await deriveKeys(env);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv, additionalData: encoderLabel('ta-te-email:v1:' + String(context)), tagLength: 128 },
    encryptionKey,
    ciphertext,
  );
  return normalizeEmail(decoder.decode(plaintext));
}

export async function playerEmail(env, row) {
  if (!row) return null;
  if (row.email_ciphertext) return decryptEmail(env, row.email_ciphertext, 'players:' + row.id);
  return row.email || null;
}

export async function migrateLegacyEmailBatch(env, limit = 50) {
  if (!env.EMAIL_VAULT_KEY) throw new Error('email_vault_not_configured');
  const duplicate = await env.DB.prepare(`SELECT lower(trim(email)) AS normalized, COUNT(*) AS n
    FROM players WHERE email IS NOT NULL AND trim(email)<>'' GROUP BY lower(trim(email)) HAVING COUNT(*)>1 LIMIT 1`).first();
  if (duplicate) throw new Error('email_migration_duplicate');
  const players = await env.DB.prepare(`SELECT id,email,email_ciphertext,email_lookup_hash FROM players
    WHERE email IS NOT NULL OR (email_ciphertext IS NOT NULL AND email_lookup_hash IS NULL) LIMIT ?`).bind(limit).all();
  const challenges = await env.DB.prepare(`SELECT token_hash,email,email_ciphertext,email_lookup_hash FROM email_challenges
    WHERE email IS NOT NULL OR (email_ciphertext IS NOT NULL AND email_lookup_hash IS NULL) LIMIT ?`).bind(limit).all();
  const statements = [];
  for (const row of players.results || []) {
    const email = row.email ? normalizeEmail(row.email) : await decryptEmail(env, row.email_ciphertext, 'players:' + row.id);
    const ciphertext = row.email_ciphertext || await encryptEmail(env, email, 'players:' + row.id);
    const lookup = row.email_lookup_hash || await emailLookupHash(env, email);
    if (row.email_ciphertext && row.email && await decryptEmail(env, row.email_ciphertext, 'players:' + row.id) !== normalizeEmail(row.email)) {
      throw new Error('email_migration_integrity_check_failed');
    }
    statements.push(env.DB.prepare(`UPDATE players SET email=NULL,email_ciphertext=?,email_lookup_hash=?,email_key_version=1
      WHERE id=?`).bind(ciphertext, lookup, row.id));
  }
  for (const row of challenges.results || []) {
    const ciphertext = row.email_ciphertext || await encryptEmail(env, row.email, 'email_challenges:' + row.token_hash);
    const lookup = row.email_lookup_hash || await emailLookupHash(env, row.email || await decryptEmail(env, row.email_ciphertext, 'email_challenges:' + row.token_hash));
    if (row.email_ciphertext && row.email && await decryptEmail(env, row.email_ciphertext, 'email_challenges:' + row.token_hash) !== normalizeEmail(row.email)) {
      throw new Error('email_migration_integrity_check_failed');
    }
    statements.push(env.DB.prepare(`UPDATE email_challenges SET email=NULL,email_ciphertext=?,email_lookup_hash=?,email_key_version=1
      WHERE token_hash=?`).bind(ciphertext, lookup, row.token_hash));
  }
  if (statements.length) await env.DB.batch(statements);
  const [remainingPlayers, remainingChallenges, encryptedPlayers, encryptedChallenges] = await Promise.all([
    env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE email IS NOT NULL').first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM email_challenges WHERE email IS NOT NULL').first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE email_ciphertext IS NOT NULL AND email_lookup_hash IS NOT NULL').first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM email_challenges WHERE email_ciphertext IS NOT NULL AND email_lookup_hash IS NOT NULL').first(),
  ]);
  return {
    playersEncrypted: Number(encryptedPlayers?.n || 0),
    challengesEncrypted: Number(encryptedChallenges?.n || 0),
    playersRemaining: Number(remainingPlayers?.n || 0),
    challengesRemaining: Number(remainingChallenges?.n || 0),
    complete: Number(remainingPlayers?.n || 0) === 0 && Number(remainingChallenges?.n || 0) === 0,
  };
}
