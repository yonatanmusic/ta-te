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


const migrationLimit = (value) => Math.max(1, Math.min(50, Number.isInteger(Number(value)) ? Number(value) : 50));

async function assertNoDuplicatePlayerEmails(env) {
  const duplicatePlaintext = await env.DB.prepare(`SELECT lower(trim(email)) AS normalized, COUNT(*) AS n
    FROM players WHERE email IS NOT NULL AND trim(email)<>'' GROUP BY lower(trim(email)) HAVING COUNT(*)>1 LIMIT 1`).first();
  if (duplicatePlaintext) throw new Error('email_migration_duplicate');
  const duplicateHashes = await env.DB.prepare(`SELECT email_lookup_hash, COUNT(*) AS n FROM players
    WHERE email_lookup_hash IS NOT NULL GROUP BY email_lookup_hash HAVING COUNT(*)>1 LIMIT 1`).first();
  if (duplicateHashes) throw new Error('email_migration_duplicate');
}

async function migrationRows(env, limit) {
  const [players, challenges] = await Promise.all([
    env.DB.prepare(`SELECT id,email,email_ciphertext,email_lookup_hash,email_key_version FROM players
      WHERE (email IS NOT NULL OR email_ciphertext IS NOT NULL)
      AND (email_ciphertext IS NULL OR email_lookup_hash IS NULL OR email_key_version IS NULL)
      LIMIT ?`).bind(limit).all(),
    env.DB.prepare(`SELECT token_hash,email,email_ciphertext,email_lookup_hash,email_key_version FROM email_challenges
      WHERE (email IS NOT NULL OR email_ciphertext IS NOT NULL)
      AND (email_ciphertext IS NULL OR email_lookup_hash IS NULL OR email_key_version IS NULL)
      LIMIT ?`).bind(limit).all(),
  ]);
  return { players: players.results || [], challenges: challenges.results || [] };
}

/**
 * Stage 1: populate ciphertext and keyed lookup hashes while retaining every
 * legacy plaintext value. Repeated calls are safe and process at most 50 rows
 * per table.
 */
export async function prepareLegacyEmailBatch(env, requestedLimit = 50) {
  if (!env.EMAIL_VAULT_KEY) throw new Error('email_vault_not_configured');
  await emailLookupHash(env, 'vault-preflight@example.invalid');
  await assertNoDuplicatePlayerEmails(env);
  const { players, challenges } = await migrationRows(env, migrationLimit(requestedLimit));
  const statements = [];

  for (const row of players) {
    if (row.email_key_version != null && Number(row.email_key_version) !== 1) throw new Error('email_migration_version_unsupported');
    const email = row.email ? normalizeEmail(row.email) : await decryptEmail(env, row.email_ciphertext, 'players:' + row.id);
    if (!email) throw new Error('email_migration_record_invalid');
    if (row.email_ciphertext) {
      const decrypted = await decryptEmail(env, row.email_ciphertext, 'players:' + row.id);
      if (decrypted !== email) throw new Error('email_migration_integrity_check_failed');
    }
    const expectedHash = await emailLookupHash(env, email);
    if (row.email_lookup_hash && row.email_lookup_hash !== expectedHash) throw new Error('email_migration_integrity_check_failed');
    const ciphertext = row.email_ciphertext || await encryptEmail(env, email, 'players:' + row.id);
    statements.push(env.DB.prepare(`UPDATE players SET email_ciphertext=?,email_lookup_hash=?,email_key_version=1
      WHERE id=?`).bind(ciphertext, expectedHash, row.id));
  }

  for (const row of challenges) {
    if (row.email_key_version != null && Number(row.email_key_version) !== 1) throw new Error('email_migration_version_unsupported');
    const email = row.email ? normalizeEmail(row.email) : await decryptEmail(env, row.email_ciphertext, 'email_challenges:' + row.token_hash);
    if (!email) throw new Error('email_migration_record_invalid');
    if (row.email_ciphertext) {
      const decrypted = await decryptEmail(env, row.email_ciphertext, 'email_challenges:' + row.token_hash);
      if (decrypted !== email) throw new Error('email_migration_integrity_check_failed');
    }
    const expectedHash = await emailLookupHash(env, email);
    if (row.email_lookup_hash && row.email_lookup_hash !== expectedHash) throw new Error('email_migration_integrity_check_failed');
    const ciphertext = row.email_ciphertext || await encryptEmail(env, email, 'email_challenges:' + row.token_hash);
    statements.push(env.DB.prepare(`UPDATE email_challenges SET email_ciphertext=?,email_lookup_hash=?,email_key_version=1
      WHERE token_hash=?`).bind(ciphertext, expectedHash, row.token_hash));
  }

  if (statements.length) await env.DB.batch(statements);
  const [playersRemaining, challengesRemaining, playersEncrypted, challengesEncrypted] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS n FROM players WHERE (email IS NOT NULL OR email_ciphertext IS NOT NULL)
      AND (email_ciphertext IS NULL OR email_lookup_hash IS NULL OR email_key_version IS NULL)`).first(),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM email_challenges WHERE (email IS NOT NULL OR email_ciphertext IS NOT NULL)
      AND (email_ciphertext IS NULL OR email_lookup_hash IS NULL OR email_key_version IS NULL)`).first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM players WHERE email_ciphertext IS NOT NULL AND email_lookup_hash IS NOT NULL AND email_key_version=1').first(),
    env.DB.prepare('SELECT COUNT(*) AS n FROM email_challenges WHERE email_ciphertext IS NOT NULL AND email_lookup_hash IS NOT NULL AND email_key_version=1').first(),
  ]);
  return {
    preparedPlayers: players.length,
    preparedChallenges: challenges.length,
    playersRemaining: Number(playersRemaining?.n || 0),
    challengesRemaining: Number(challengesRemaining?.n || 0),
    playersEncrypted: Number(playersEncrypted?.n || 0),
    challengesEncrypted: Number(challengesEncrypted?.n || 0),
    complete: Number(playersRemaining?.n || 0) === 0 && Number(challengesRemaining?.n || 0) === 0,
    plaintextRetained: true,
  };
}

// Shared helper for the owner dashboard's small, repeatable migration batches.
export async function migrateLegacyEmailBatch(env, requestedLimit = 50) {
  return prepareLegacyEmailBatch(env, requestedLimit);
}

/**
 * Stage 2: independently decrypt and authenticate every email-bearing row.
 * Finalization refuses to run if any row fails or if the dataset exceeds the
 * bounded verification ceiling.
 */
export async function verifyLegacyEmailVault(env) {
  if (!env.EMAIL_VAULT_KEY) throw new Error('email_vault_not_configured');
  const [playersResult, challengesResult] = await Promise.all([
    env.DB.prepare('SELECT id,email,email_ciphertext,email_lookup_hash,email_key_version FROM players WHERE email IS NOT NULL OR email_ciphertext IS NOT NULL').all(),
    env.DB.prepare('SELECT token_hash,email,email_ciphertext,email_lookup_hash,email_key_version FROM email_challenges WHERE email IS NOT NULL OR email_ciphertext IS NOT NULL').all(),
  ]);
  const players = playersResult.results || [];
  const challenges = challengesResult.results || [];
  if (players.length + challenges.length > 1000) {
    return { valid: false, reason: 'verification_dataset_too_large', playersChecked: 0, challengesChecked: 0 };
  }
  const seenEmails = new Set();
  const seenHashes = new Set();
  for (const row of players) {
    if (!row.email_ciphertext || !row.email_lookup_hash || Number(row.email_key_version) !== 1) {
      return { valid: false, reason: 'player_encryption_missing', playersChecked: 0, challengesChecked: 0 };
    }
    const decrypted = await decryptEmail(env, row.email_ciphertext, 'players:' + row.id);
    const expectedHash = await emailLookupHash(env, decrypted);
    if (row.email && normalizeEmail(row.email) !== decrypted) {
      return { valid: false, reason: 'player_plaintext_mismatch', playersChecked: 0, challengesChecked: 0 };
    }
    if (row.email_lookup_hash !== expectedHash || seenEmails.has(decrypted) || seenHashes.has(row.email_lookup_hash)) {
      return { valid: false, reason: 'player_lookup_integrity_failed', playersChecked: 0, challengesChecked: 0 };
    }
    seenEmails.add(decrypted);
    seenHashes.add(row.email_lookup_hash);
  }
  for (const row of challenges) {
    if (!row.email_ciphertext || !row.email_lookup_hash || Number(row.email_key_version) !== 1) {
      return { valid: false, reason: 'challenge_encryption_missing', playersChecked: players.length, challengesChecked: 0 };
    }
    const decrypted = await decryptEmail(env, row.email_ciphertext, 'email_challenges:' + row.token_hash);
    const expectedHash = await emailLookupHash(env, decrypted);
    if (row.email && normalizeEmail(row.email) !== decrypted) {
      return { valid: false, reason: 'challenge_plaintext_mismatch', playersChecked: players.length, challengesChecked: 0 };
    }
    if (row.email_lookup_hash !== expectedHash) {
      return { valid: false, reason: 'challenge_lookup_integrity_failed', playersChecked: players.length, challengesChecked: 0 };
    }
  }
  return {
    valid: true,
    playersChecked: players.length,
    challengesChecked: challenges.length,
    plaintextPlayerEmails: players.filter((row) => row.email != null).length,
    plaintextChallengeEmails: challenges.filter((row) => row.email != null).length,
  };
}

/**
 * Stage 3: repeat the full cryptographic verification immediately before the
 * two clearing statements. Plaintext is cleared only after every row passes.
 */
export async function finalizeLegacyEmailVault(env) {
  const verification = await verifyLegacyEmailVault(env);
  if (!verification.valid) throw new Error('email_migration_verification_failed:' + verification.reason);
  const results = await env.DB.batch([
    env.DB.prepare(`UPDATE players SET email=NULL WHERE email IS NOT NULL
      AND email_ciphertext IS NOT NULL AND email_lookup_hash IS NOT NULL AND email_key_version=1`),
    env.DB.prepare(`UPDATE email_challenges SET email=NULL WHERE email IS NOT NULL
      AND email_ciphertext IS NOT NULL AND email_lookup_hash IS NOT NULL AND email_key_version=1`),
  ]);
  const after = await verifyLegacyEmailVault(env);
  if (!after.valid || after.plaintextPlayerEmails !== 0 || after.plaintextChallengeEmails !== 0) {
    throw new Error('email_migration_post_finalize_verification_failed');
  }
  return {
    finalizedPlayers: Number(results[0]?.meta?.changes || 0),
    finalizedChallenges: Number(results[1]?.meta?.changes || 0),
    verification: after,
    plaintextRetained: after.plaintextPlayerEmails > 0 || after.plaintextChallengeEmails > 0,
  };
}
