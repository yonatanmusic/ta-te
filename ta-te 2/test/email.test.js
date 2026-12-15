import { describe, it, expect, vi, afterEach } from 'vitest';
import { sendGmail } from '../src/email.js';

describe('Gmail API email sender', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('stays inactive until all Gmail secrets are configured', async () => {
    const fetcher = vi.fn();
    const result = await sendGmail({}, { to: 'student@example.com', subject: 'Test', text: 'Test' }, fetcher);
    expect(result).toEqual({ sent: false, reason: 'not_configured' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('refreshes an OAuth token and sends a base64url MIME message through Gmail API', async () => {
    const calls = [];
    const fetcher = vi.fn(async (url, options) => {
      calls.push({ url, options });
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'short-lived-access-token', expires_in: 3600 }), { status: 200 });
      }
      return new Response(JSON.stringify({ id: 'gmail-message-id' }), { status: 200 });
    });
    const result = await sendGmail({
      GMAIL_CLIENT_ID: 'client-id',
      GMAIL_CLIENT_SECRET: 'client-secret',
      GMAIL_REFRESH_TOKEN: 'refresh-token',
      GMAIL_FROM: 'notifications@example.com',
    }, { to: 'learner@example.com', subject: 'Verify your Ta-Te email', text: 'Open this verification link.' }, fetcher);

    expect(result).toEqual({ sent: true, id: 'gmail-message-id' });
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('https://oauth2.googleapis.com/token');
    expect(new URLSearchParams(calls[0].options.body).get('grant_type')).toBe('refresh_token');
    expect(calls[1].url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(calls[1].options.headers.Authorization).toBe('Bearer short-lived-access-token');
    const raw = JSON.parse(calls[1].options.body).raw;
    const decoded = atob(raw.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - raw.length % 4) % 4));
    expect(decoded).toContain('To: learner@example.com');
    expect(decoded).toContain('Subject: Verify your Ta-Te email');
    expect(decoded).toContain('Open this verification link.');
  });

  it('does not leak OAuth or provider response details in errors', async () => {
    const fetcher = vi.fn(async () => new Response('sensitive provider error', { status: 401 }));
    await expect(sendGmail({
      GMAIL_CLIENT_ID: 'client-id',
      GMAIL_CLIENT_SECRET: 'client-secret',
      GMAIL_REFRESH_TOKEN: 'refresh-token',
      GMAIL_FROM: 'notifications@example.com',
    }, { to: 'learner@example.com', subject: 'Test', text: 'Test' }, fetcher)).rejects.toThrow('gmail_auth_failed');
  });
});
