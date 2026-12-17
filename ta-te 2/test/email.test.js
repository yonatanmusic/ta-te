import { describe, it, expect, vi } from 'vitest';
import { sendGmail, isGmailConfigured } from '../src/email.js';

function fakeSmtp() {
  const commands = [];
  const responses = [
    '220 smtp.gmail.com ESMTP ready\r\n',
    '250-smtp.gmail.com\r\n250 AUTH LOGIN\r\n',
    '334 VXNlcm5hbWU6\r\n',
    '334 UGFzc3dvcmQ6\r\n',
    '235 2.7.0 Accepted\r\n',
    '250 2.1.0 OK\r\n',
    '250 2.1.5 OK\r\n',
    '354 Go ahead\r\n',
    '250 2.0.0 queued\r\n',
    '221 2.0.0 closing\r\n',
  ];
  let responseIndex = 0;
  const socket = {
    opened: Promise.resolve(),
    readable: new ReadableStream({
      pull(controller) {
        if (responseIndex < responses.length) {
          controller.enqueue(new TextEncoder().encode(responses[responseIndex++]));
        } else controller.close();
      },
    }),
    writable: new WritableStream({
      write(chunk) { commands.push(new TextDecoder().decode(chunk)); },
    }),
    close: vi.fn(async()=>{}),
  };
  return { socket, commands, connector: vi.fn(()=>socket) };
}

describe('Gmail SMTP email sender', () => {
  it('stays inactive until SMTP credentials are configured', async () => {
    const connector=vi.fn();
    const result=await sendGmail({}, {to:'student@example.com',subject:'Test',text:'Test'}, connector);
    expect(result).toEqual({sent:false,reason:'not_configured'});
    expect(connector).not.toHaveBeenCalled();
  });

  it('authenticates to smtp.gmail.com over implicit TLS and submits a MIME message', async () => {
    const smtp=fakeSmtp();
    const result=await sendGmail({
      GMAIL_SMTP_USER:'tate.netpage@gmail.com',
      GMAIL_SMTP_APP_PASSWORD:'abcd efgh ijkl mnop',
      GMAIL_FROM:'tate.netpage@gmail.com',
    }, {to:'learner@example.com',subject:'Verify your Ta-Te email',text:'Open this verification link.'}, smtp.connector);

    expect(result).toEqual({sent:true,id:null});
    expect(smtp.connector).toHaveBeenCalledWith({hostname:'smtp.gmail.com',port:465},{secureTransport:'on'});
    const transcript=smtp.commands.join('');
    expect(transcript).toContain('AUTH LOGIN');
    expect(transcript).toContain(btoa('tate.netpage@gmail.com'));
    expect(transcript).toContain(btoa('abcdefghijklmnop'));
    expect(transcript).toContain('MAIL FROM:<tate.netpage@gmail.com>');
    expect(transcript).toContain('RCPT TO:<learner@example.com>');
    expect(transcript).toContain('Subject: =?UTF-8?B?');
    expect(transcript).toContain(btoa('Open this verification link.'));
    expect(transcript).toContain('\r\n.\r\n');
  });

  it('does not expose SMTP credentials or provider responses on authentication errors', async () => {
    let reads=0;
    const items=['220 ready\r\n','250 hello\r\n','334 username\r\n','334 password\r\n','535 5.7.8 bad credentials\r\n'];
    const smtp=fakeSmtp();
    const socket={...smtp.socket,readable:new ReadableStream({pull(controller){if(reads<items.length)controller.enqueue(new TextEncoder().encode(items[reads++]));else controller.close();}})};
    await expect(sendGmail({
      GMAIL_SMTP_USER:'tate.netpage@gmail.com',
      GMAIL_SMTP_APP_PASSWORD:'not-a-real-secret',
      GMAIL_FROM:'tate.netpage@gmail.com',
    },{to:'learner@example.com',subject:'Test',text:'Test'},()=>socket)).rejects.toThrow('gmail_smtp_auth_failed');
  });
});


describe('Gmail OAuth email sender', () => {
  const oauthEnv = {
    GMAIL_CLIENT_ID: 'client-id',
    GMAIL_CLIENT_SECRET: 'client-secret',
    GMAIL_REFRESH_TOKEN: 'refresh-token',
    GMAIL_FROM: 'tate.netpage@gmail.com',
  };

  it('recognizes OAuth and SMTP configurations using the same readiness logic', () => {
    expect(isGmailConfigured(oauthEnv)).toBe(true);
    expect(isGmailConfigured({
      GMAIL_SMTP_USER: 'tate.netpage@gmail.com',
      GMAIL_SMTP_APP_PASSWORD: 'app-password',
      GMAIL_FROM: 'tate.netpage@gmail.com',
    })).toBe(true);
    expect(isGmailConfigured({})).toBe(false);
  });

  it('refreshes an OAuth access token and sends a base64url MIME message through Gmail API', async () => {
    const calls = [];
    const fetcher = vi.fn(async (url, options) => {
      calls.push({ url, options });
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'short-lived-token' }), {
          status: 200, headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ id: 'gmail-message-id' }), {
        status: 200, headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await sendGmail(oauthEnv, {
      to: 'learner@example.com',
      subject: 'Verify your Ta-Te email',
      text: 'Open this verification link.',
    }, undefined, fetcher);

    expect(result).toEqual({ sent: true, id: 'gmail-message-id' });
    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe('https://oauth2.googleapis.com/token');
    expect(String(calls[0].options.body)).toContain('grant_type=refresh_token');
    expect(calls[1].url).toBe('https://gmail.googleapis.com/gmail/v1/users/me/messages/send');
    expect(calls[1].options.headers.Authorization).toBe('Bearer short-lived-token');
    const raw = JSON.parse(calls[1].options.body).raw;
    const decoded = Buffer.from(raw, 'base64url').toString('utf8');
    expect(decoded).toContain('To: <learner@example.com>');
    expect(decoded).toContain('Subject: =?UTF-8?B?');
    expect(decoded).toContain(btoa('Open this verification link.'));
  });

  it('returns a generic error when OAuth token exchange fails', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 }));
    await expect(sendGmail(oauthEnv, {
      to: 'learner@example.com', subject: 'Test', text: 'Test',
    }, undefined, fetcher)).rejects.toThrow('gmail_oauth_token_failed');
  });
});
