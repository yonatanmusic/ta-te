import test from 'node:test';
import assert from 'node:assert/strict';
const { encryptPayload, vapidToken, readBody } = await import('../src/push.js');

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const concat = (...parts) => Buffer.concat(parts.map((part) => Buffer.from(part)));
async function hmac(key, data) {
  const imported = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', imported, data));
}
async function extract(salt, ikm) { return hmac(salt, ikm); }
async function expand(prk, info, length) {
  let output = Buffer.alloc(0), previous = Buffer.alloc(0), counter = 1;
  while (output.length < length) {
    previous = Buffer.from(await hmac(prk, concat(previous, info, Buffer.from([counter++]))));
    output = concat(output, previous);
  }
  return output.subarray(0, length);
}

test('Web Push aes128gcm payload round-trips through ECDH and HKDF', async () => {
  const receiver = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const receiverPublic = new Uint8Array(await crypto.subtle.exportKey('raw', receiver.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const payload = { title: 'Ta-Te test', body: 'Encrypted push works', url: '/education.html' };
  const record = await encryptPayload({ p256dh: b64url(receiverPublic), auth: b64url(auth) }, payload);

  const salt = record.slice(0, 16);
  const recordSize = new DataView(record.buffer, record.byteOffset + 16, 4).getUint32(0);
  const keyLength = record[20];
  assert.equal(recordSize, 4096);
  assert.equal(keyLength, 65);
  const serverPublic = record.slice(21, 21 + keyLength);
  const ciphertext = record.slice(21 + keyLength);
  const peer = await crypto.subtle.importKey('raw', serverPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, receiver.privateKey, 256));
  const prkKey = await extract(auth, shared);
  const ikm = await expand(prkKey, concat(Buffer.from('WebPush: info\0'), receiverPublic, serverPublic), 32);
  const prk = await extract(salt, ikm);
  const cek = await expand(prk, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await expand(prk, Buffer.from('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['decrypt']);
  const plaintext = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, aes, ciphertext));
  assert.equal(plaintext[plaintext.length - 1], 2);
  assert.deepEqual(JSON.parse(new TextDecoder().decode(plaintext.slice(0, -1))), payload);
});

test('VAPID token has a verifiable ES256 signature and correct audience', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const privateJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const publicRaw = new Uint8Array([4, ...Buffer.from(privateJwk.x, 'base64url'), ...Buffer.from(privateJwk.y, 'base64url')]);
  const env = { VAPID_PUBLIC_KEY: b64url(publicRaw), VAPID_PRIVATE_KEY: privateJwk.d, VAPID_SUBJECT: 'mailto:test@example.com' };
  const endpoint = 'https://fcm.googleapis.com/fcm/send/example';
  const token = await vapidToken(endpoint, env);
  const [header, claims, signature] = token.split('.');
  const publicKey = await crypto.subtle.importKey('raw', publicRaw, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.equal(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, publicKey, Buffer.from(signature, 'base64url'), Buffer.from(header + '.' + claims)), true);
  const decoded = JSON.parse(Buffer.from(claims, 'base64url').toString('utf8'));
  assert.equal(decoded.aud, 'https://fcm.googleapis.com');
  assert.equal(decoded.sub, 'mailto:test@example.com');
  assert.ok(decoded.exp > Math.floor(Date.now() / 1000));
});


test('push API request bodies are parsed within the configured byte limit', async () => {
  const request = new Request('https://ta-te.test/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: 'https://fcm.googleapis.com/fcm/send/test' }),
  });
  assert.deepEqual(await readBody(request), { endpoint: 'https://fcm.googleapis.com/fcm/send/test' });
});

test('push API rejects oversized streamed bodies even without Content-Length', async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(16001)); },
    cancel() { cancelled = true; },
  });
  const request = new Request('https://ta-te.test/api/push/subscribe', {
    method: 'POST', body: stream, duplex: 'half',
  });
  await assert.rejects(readBody(request), /too_large/);
  assert.equal(cancelled, true);
});
