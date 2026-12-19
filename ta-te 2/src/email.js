const encoder = new TextEncoder();
const EMAIL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const validAddress = (value) => typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value);

function base64Utf8(value) {
  const bytes = encoder.encode(String(value ?? ''));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function safeHeader(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
}

function wrapBase64(value) {
  return value.match(/.{1,76}/g)?.join('\r\n') || '';
}

class SmtpChannel {
  constructor(socket) {
    this.reader = socket.readable.getReader();
    this.writer = socket.writable.getWriter();
    this.decoder = new TextDecoder();
    this.buffer = '';
  }

  async line() {
    while (true) {
      const end = this.buffer.indexOf('\r\n');
      if (end >= 0) {
        const value = this.buffer.slice(0, end);
        this.buffer = this.buffer.slice(end + 2);
        return value;
      }
      const { value, done } = await this.reader.read();
      if (done) throw new Error('smtp_connection_closed');
      this.buffer += this.decoder.decode(value, { stream: true });
      if (this.buffer.length > 32768) throw new Error('smtp_response_too_large');
    }
  }

  async response() {
    const first = await this.line();
    const match = first.match(/^(\d{3})([ -])/);
    if (!match) throw new Error('smtp_response_invalid');
    const code = Number(match[1]);
    const lines = [first];
    let line = first;
    while (line.startsWith(String(code) + '-')) {
      line = await this.line();
      lines.push(line);
    }
    if (!line.startsWith(String(code) + ' ')) throw new Error('smtp_response_invalid');
    return { code, lines };
  }

  async write(value) {
    await this.writer.write(encoder.encode(value));
  }

  async command(value, expected) {
    await this.write(value + '\r\n');
    const response = await this.response();
    if (!expected.includes(response.code)) {
      if (response.code === 535 || response.code === 534) throw new Error('gmail_smtp_auth_failed');
      throw new Error('gmail_smtp_rejected');
    }
    return response;
  }

  async close() {
    try { await this.writer.close(); } catch {}
    try { await this.reader.cancel(); } catch {}
  }
}

function oauthConfigured(env) {
  return Boolean(env.GMAIL_CLIENT_ID && env.GMAIL_CLIENT_SECRET && env.GMAIL_REFRESH_TOKEN && env.GMAIL_FROM);
}

function smtpAppPassword(env) {
  return env.GMAIL_SMTP_APP_PASSWORD || env.GMAIL_SMTP_APP_PASWORD || '';
}

function smtpConfigured(env) {
  const username = env.GMAIL_SMTP_USER || env.GMAIL_FROM || '';
  return Boolean(username && smtpAppPassword(env) && env.GMAIL_FROM);
}

export function isGmailConfigured(env) {
  return oauthConfigured(env) || smtpConfigured(env);
}

function resendConfigured(env) {
  return Boolean(env.RESEND_API_KEY && env.RESEND_FROM);
}

export function isEmailConfigured(env) {
  return resendConfigured(env) || isGmailConfigured(env);
}

function mimeMessage({ to, from, subject, text }) {
  const encodedSubject = '=?UTF-8?B?' + base64Utf8(safeHeader(subject)) + '?=';
  return [
    'From: Ta-Te <' + from + '>',
    'To: <' + to + '>',
    'Subject: ' + encodedSubject,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(base64Utf8(text)),
  ].join('\r\n');
}

async function sendGmailOAuth(env, message, fetcher) {
  const tokenResponse = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.GMAIL_CLIENT_ID,
      client_secret: env.GMAIL_CLIENT_SECRET,
      refresh_token: env.GMAIL_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const tokenPayload = await tokenResponse.json().catch(() => null);
  if (!tokenResponse.ok || !tokenPayload?.access_token) throw new Error('gmail_oauth_token_failed');

  const raw = base64Utf8(mimeMessage(message))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  const sentResponse = await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + tokenPayload.access_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ raw }),
  });
  const sentPayload = await sentResponse.json().catch(() => null);
  if (!sentResponse.ok) throw new Error('gmail_oauth_send_failed');
  return { sent: true, id: sentPayload?.id || null };
}

export async function sendGmail(env, { to, subject, text }, socketConnector, fetcher = fetch) {
  const from = env.GMAIL_FROM || env.GMAIL_SMTP_USER || '';
  if (!isGmailConfigured(env)) return { sent: false, reason: 'not_configured' };
  if (![to, from].every((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '')))) {
    throw new Error('gmail_address_invalid');
  }
  if (oauthConfigured(env)) {
    return sendGmailOAuth(env, { to, from, subject, text }, fetcher);
  }

  const username = env.GMAIL_SMTP_USER || from;
  const password = smtpAppPassword(env);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username)) throw new Error('gmail_address_invalid');
  const connector = socketConnector || (await import('cloudflare:sockets')).connect;
  let socket;
  const channelRef = { current: null };
  try {
    socket = connector({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on' });
    await socket.opened;
    const channel = new SmtpChannel(socket);
    channelRef.current = channel;
    const greeting = await channel.response();
    if (greeting.code !== 220) throw new Error('gmail_smtp_unavailable');

    await channel.command('EHLO ta-te.netpage.workers.dev', [250]);
    await channel.command('AUTH LOGIN', [334]);
    await channel.command(base64Utf8(username), [334]);
    await channel.command(base64Utf8(password.replace(/\s/g, '')), [235]);
    await channel.command('MAIL FROM:<' + from + '>', [250]);
    await channel.command('RCPT TO:<' + to + '>', [250, 251]);
    await channel.command('DATA', [354]);

    await channel.write(mimeMessage({ to, from, subject, text }) + '\r\n.\r\n');
    const accepted = await channel.response();
    if (accepted.code !== 250) throw new Error('gmail_smtp_rejected');
    await channel.command('QUIT', [221]);
    return { sent: true, id: null };
  } catch (error) {
    if (error?.message === 'gmail_smtp_auth_failed' || error?.message === 'gmail_smtp_rejected') throw error;
    throw new Error('gmail_smtp_failed');
  } finally {
    if (channelRef.current) await channelRef.current.close();
    try { await socket?.close(); } catch {}
  }
}


export async function sendResend(env, { to, subject, text }, fetcher = fetch) {
  if (!resendConfigured(env)) return { sent: false, reason: 'not_configured' };
  const recipient = String(to || '').trim();
  const from = String(env.RESEND_FROM || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient) ||
      !from || from.length > 320 || /[\r\n\0]/.test(from)) {
    throw new Error('resend_address_invalid');
  }
  const payload = { from, to: [recipient], subject: safeHeader(subject), text: String(text ?? '') };
  if (env.RESEND_REPLY_TO) {
    const replyTo = String(env.RESEND_REPLY_TO).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(replyTo) || /[\r\n\0]/.test(replyTo)) {
      throw new Error('resend_reply_to_invalid');
    }
    payload.reply_to = replyTo;
  }
  const response = await fetcher('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + env.RESEND_API_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.id) throw new Error('resend_send_failed');
  return { sent: true, id: result.id };
}

export async function sendEmail(env, message, socketConnector, fetcher = fetch) {
  if (resendConfigured(env)) return sendResend(env, message, fetcher);
  return sendGmail(env, message, socketConnector, fetcher);
}
