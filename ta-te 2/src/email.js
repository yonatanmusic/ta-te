const encoder = new TextEncoder();

function base64Url(bytes) {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
}

const header = (value) => String(value || '').replace(/[\\r\\n]+/g, ' ').trim();

export async function sendGmail(env, { to, subject, text }, fetcher = fetch) {
  const clientId = env.GMAIL_CLIENT_ID;
  const clientSecret = env.GMAIL_CLIENT_SECRET;
  const refreshToken = env.GMAIL_REFRESH_TOKEN;
  const from = env.GMAIL_FROM;
  if (!clientId || !clientSecret || !refreshToken || !from) {
    return { sent: false, reason: 'not_configured' };
  }
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(String(to || '')) || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(String(from))) {
    throw new Error('gmail_address_invalid');
  }

  const tokenResponse = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!tokenResponse.ok) throw new Error('gmail_auth_failed');
  const tokenPayload = await tokenResponse.json();
  if (!tokenPayload.access_token) throw new Error('gmail_auth_failed');

  const message = [
    `From: ${header(from)}`,
    `To: ${header(to)}`,
    `Subject: ${header(subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    '',
    String(text || '').replace(/\\r\\n/g, '\\n'),
  ].join('\\r\\n');
  const raw = base64Url(encoder.encode(message));
  const sendResponse = await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${tokenPayload.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });
  if (!sendResponse.ok) {
    if (sendResponse.status === 429) throw new Error('gmail_rate_limited');
    throw new Error('gmail_send_failed');
  }
  const sent = await sendResponse.json().catch(() => ({}));
  return { sent: true, id: sent.id || null };
}
