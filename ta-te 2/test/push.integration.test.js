import { env } from "cloudflare:workers";
import { describe, it, expect } from "vitest";
import { handlePushApi } from "../src/push.js";

const encoder = new TextEncoder();
const hex = (bytes) => [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
const base64url = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");

describe("push subscription safeguards", () => {
  it("caps each account at ten registered devices while allowing endpoint refresh", async () => {
    const playerId = crypto.randomUUID();
    const username = "push_" + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const token = "a".repeat(64);
    const tokenHash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(token))));
    await env.DB.batch([
      env.DB.prepare("INSERT INTO players (id, username, email, email_verified, password_hash, password_salt) VALUES (?, ?, NULL, 0, ?, ?)")
        .bind(playerId, username, "test-hash", "test-salt"),
      env.DB.prepare("INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)")
        .bind(tokenHash, playerId, new Date(Date.now() + 60 * 60_000).toISOString()),
    ]);

    const p256dh = base64url(new Uint8Array(65).fill(7));
    const auth = base64url(new Uint8Array(16).fill(9));
    const subscribe = async (endpoint) => handlePushApi(new Request("https://ta-te.test/api/push/subscribe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Origin": "https://ta-te.test",
        "Cookie": "__Host-ta_te_session=" + token,
      },
      body: JSON.stringify({ endpoint, keys: { p256dh, auth } }),
    }), env);

    try {
      for (let index = 0; index < 10; index++) {
        const response = await subscribe("https://fcm.googleapis.com/fcm/send/device-" + index);
        expect(response.status).toBe(200);
        expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      }
      const refresh = await subscribe("https://fcm.googleapis.com/fcm/send/device-0");
      expect(refresh.status).toBe(200);
      const overflow = await subscribe("https://fcm.googleapis.com/fcm/send/device-10");
      expect(overflow.status).toBe(429);
      expect((await overflow.json()).error).toBe("subscription_limit_reached");
      const rows = await env.DB.prepare("SELECT COUNT(*) AS count FROM push_subscriptions WHERE player_id=?").bind(playerId).first();
      expect(rows.count).toBe(10);
    } finally {
      await env.DB.batch([
        env.DB.prepare("DELETE FROM push_subscriptions WHERE player_id=?").bind(playerId),
        env.DB.prepare("DELETE FROM sessions WHERE player_id=?").bind(playerId),
        env.DB.prepare("DELETE FROM players WHERE id=?").bind(playerId),
      ]);
    }
  });
});
