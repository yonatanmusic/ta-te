import { exports } from "cloudflare:workers";
import { describe, it, expect } from "vitest";

const json = (value) => JSON.stringify(value);
const api = (path, options = {}) => exports.default.fetch("https://ta-te.test" + path, options);

describe("Ta-Te account and progression API", () => {
  it("registers securely, persists harvests/stars/rewards, and supports logout/login", async () => {
    const username = "user_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const password = "Rhythm-Tea-2026!";
    const registered = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username, password }),
    });
    expect(registered.status).toBe(201);
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    expect(cookie).toContain("__Host-ta_te_session=");
    const initial = await registered.json();
    expect(initial.user.username).toBe(username);
    expect(initial.progress.rhythmPoints).toBe(0);

    const complete = (stage, accuracy) => api("/api/progress/complete", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ stage, accuracy, turns: 4 }),
    });
    const first = await complete(1, 0.96);
    expect(first.status).toBe(200);
    const firstData = await first.json();
    expect(firstData.reward.stars).toBe(3);
    expect(firstData.reward.teaEarned).toBe(true);
    expect(firstData.progress.rhythmPoints).toBe(80);
    expect(firstData.progress.teas).toEqual([1]);
    expect(firstData.progress.achievements.map((a) => a.id)).toContain("perfect_harvest");

    const replay = await complete(1, 0.80);
    const replayData = await replay.json();
    expect(replayData.reward.stars).toBe(3);
    expect(replayData.reward.teaEarned).toBe(false);
    expect(replayData.reward.rhythmPointsEarned).toBe(0);
    expect(replayData.progress.rhythmPoints).toBe(80);

    const second = await complete(2, 0.80);
    const secondData = await second.json();
    expect(secondData.progress.rhythmPoints).toBe(150);
    expect(secondData.progress.teas).toEqual([1, 2]);
    expect(secondData.progress.planets).toEqual([
      { stage: 1, stars: 3, attempts: 2 },
      { stage: 2, stars: 2, attempts: 1 },
    ]);

    const bought = await api('/api/shop/buy', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: json({ item: 'cup_mint' }) });
    expect(bought.status).toBe(200);
    const boughtData = await bought.json();
    expect(boughtData.rhythmPoints).toBe(70);
    expect(boughtData.ownedItems).toContain('cup_mint');
    const equipped = await api('/api/shop/equip', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: json({ item: 'cup_mint' }) });
    expect(equipped.status).toBe(200);
    expect((await equipped.json()).selectedItem).toBe('cup_mint');
    const shop = await api('/api/shop', { headers: { Cookie: cookie } });
    expect((await shop.json()).rhythmPoints).toBe(70);

    const logout = await api("/api/auth/logout", {
      method: "POST",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(logout.status).toBe(200);
    const signedOut = await api("/api/auth/me");
    expect((await signedOut.json()).user).toBeNull();

    const login = await api("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ identifier: username, password }),
    });
    expect(login.status).toBe(200);
    expect((await login.json()).progress.rhythmPoints).toBe(70);
  });

  it("rejects weak passwords and invalid usernames", async () => {
    const shortPassword = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username: "valid_user", password: "short" }),
    });
    expect(shortPassword.status).toBe(400);
    expect((await shortPassword.json()).error).toBe("password_invalid");

    const invalidName = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username: "x", password: "Long-enough-password" }),
    });
    expect(invalidName.status).toBe(400);
    expect((await invalidName.json()).error).toBe("username_invalid");
  });
});
