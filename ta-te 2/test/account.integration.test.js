import { env, exports } from "cloudflare:workers";
import { describe, it, expect } from "vitest";
import { decryptEmail, encryptEmail, emailLookupHash } from "../src/email-vault.js";
import { handleAccountApi, purgeExpiredAccountData } from "../src/account.js";

const json = (value) => JSON.stringify(value);
let testRegistrationIp = 1;
const api = (path, options = {}) => {
  if (path === "/api/auth/register" && typeof options.body === "string") {
    try {
      const payload = JSON.parse(options.body);
      payload.termsAccepted = true;
      payload.privacyAcknowledged = true;
      payload.agePermissionConfirmed = true;
      options = { ...options, body: json(payload) };
    } catch { /* Preserve malformed test payloads unchanged. */ }
  }
  if (path === "/api/auth/register" && !new Headers(options.headers || {}).has("CF-Connecting-IP")) {
    const headers = new Headers(options.headers || {});
    headers.set("CF-Connecting-IP", "192.0.2." + testRegistrationIp);
    headers.set("X-Test-Client", "account-registration-" + testRegistrationIp++);
    options = { ...options, headers };
  }
  return exports.default.fetch("https://ta-te.test" + path, options);
};

describe("Ta-Te legal registration acknowledgements", () => {
  it("rejects registration without acknowledgements and stores the accepted document versions", async () => {
    const username = "legal_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const missing = await exports.default.fetch("https://ta-te.test/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.240", "X-Test-Client": "legal-missing" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: "legal_acceptance_required" });

    const created = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.241", "X-Test-Client": "legal-accepted" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    expect(created.status).toBe(201);
    const { user } = await created.json();
    expect(user.id).toBeTruthy();
  });
});

describe("Ta-Te account and progression API", () => {
  it("stages, verifies, and only then finalizes legacy email encryption for owners", async () => {
    const username = "legacy_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const registered = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    expect(registered.status).toBe(201);
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    const player = (await registered.json()).user;
    const email = username + "@example.com";
    const tokenHash = "legacy_" + crypto.randomUUID().replaceAll("-", "");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    await env.DB.prepare("UPDATE players SET email=?,email_verified=1 WHERE id=?").bind(email, player.id).run();
    await env.DB.prepare("INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at) VALUES (?,?,?,'verify',?)")
      .bind(tokenHash, player.id, email, expiresAt).run();

    const missingOrigin = await api("/api/owner/email-vault-migration", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ confirm: "TA-TE-EMAIL-VAULT-MIGRATION", action: "prepare" }),
    });
    expect(missingOrigin.status).toBe(403);

    const callMigration = (payload) => api("/api/owner/email-vault-migration", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie, Origin: "https://ta-te.test" },
      body: json({ confirm: "TA-TE-EMAIL-VAULT-MIGRATION", ...payload }),
    });

    expect((await callMigration({ action: "prepare" })).status).toBe(403);
    await env.DB.prepare("INSERT INTO owner_roles (player_id) VALUES (?)").bind(player.id).run();

    const prepared = await callMigration({ action: "prepare", limit: 50 });
    expect(prepared.status).toBe(200);
    expect((await prepared.json()).complete).toBe(true);
    const beforeFinalize = await env.DB.prepare("SELECT email,email_ciphertext,email_lookup_hash,email_key_version FROM players WHERE id=?").bind(player.id).first();
    expect(beforeFinalize.email).toBe(email);
    expect(beforeFinalize.email_ciphertext).toMatch(/^v1\./);
    expect(beforeFinalize.email_lookup_hash).toBeTruthy();
    expect(beforeFinalize.email_key_version).toBe(1);

    const verified = await callMigration({ action: "verify" });
    expect(verified.status).toBe(200);
    expect((await verified.json()).valid).toBe(true);

    const blockedFinalize = await callMigration({ action: "finalize" });
    expect(blockedFinalize.status).toBe(400);
    const finalized = await callMigration({ action: "finalize", finalizeConfirm: "CLEAR-PLAINTEXT-EMAILS" });
    expect(finalized.status).toBe(200);
    const finalizedBody = await finalized.json();
    expect(finalizedBody.plaintextRetained).toBe(false);
    expect(finalizedBody.verification.plaintextPlayerEmails).toBe(0);
    expect(finalizedBody.verification.plaintextChallengeEmails).toBe(0);

    const storedPlayer = await env.DB.prepare("SELECT id,username,email,email_verified,email_ciphertext,email_lookup_hash,email_key_version FROM players WHERE id=?").bind(player.id).first();
    expect(storedPlayer.username).toBe(username);
    expect(storedPlayer.email).toBeNull();
    expect(storedPlayer.email_verified).toBe(1);
    expect(storedPlayer.email_lookup_hash).toBeTruthy();
    expect(storedPlayer.email_key_version).toBe(1);
    expect(await decryptEmail(env, storedPlayer.email_ciphertext, "players:" + player.id)).toBe(email);

    const storedChallenge = await env.DB.prepare("SELECT token_hash,player_id,email,purpose,expires_at,email_ciphertext,email_lookup_hash,email_key_version FROM email_challenges WHERE token_hash=?").bind(tokenHash).first();
    expect(storedChallenge.player_id).toBe(player.id);
    expect(storedChallenge.email).toBeNull();
    expect(storedChallenge.purpose).toBe("verify");
    expect(storedChallenge.expires_at).toBe(expiresAt);
    expect(storedChallenge.email_lookup_hash).toBeTruthy();
    expect(storedChallenge.email_key_version).toBe(1);
    expect(await decryptEmail(env, storedChallenge.email_ciphertext, "email_challenges:" + tokenHash)).toBe(email);
  });

  it("requires current-password reauthentication before changing an email address", async () => {
    const username = "reauth_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const password = "Rhythm-Tea-2026!";
    const registered = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username, password }),
    });
    expect(registered.status).toBe(201);
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    const player = (await registered.json()).user;
    const update = (candidate) => api("/api/auth/email/update", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ email: username + "@example.com", password: candidate }),
    });

    expect((await update("")).status).toBe(401);
    expect((await update("Incorrect-Password-2026!")).status).toBe(401);
    const accepted = await update(password);
    expect(accepted.status).toBe(200);
    const stored = await env.DB.prepare("SELECT email,email_ciphertext,email_lookup_hash,email_verified FROM players WHERE id=?").bind(player.id).first();
    expect(stored.email).toBeNull();
    expect(stored.email_ciphertext).toMatch(/^v1\./);
    expect(stored.email_lookup_hash).toBeTruthy();
    expect(stored.email_verified).toBe(0);
  });

  it("stores email as authenticated ciphertext", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const username = "vault_" + suffix;
    const email = "student-" + suffix + "@example.com";
    const password = "Rhythm-Tea-2026!";
    const registered = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username, email, password }),
    });
    expect(registered.status).toBe(201);
    const payload = await registered.json();
    expect(payload.user.email).toBe(email);
    const stored = await env.DB.prepare("SELECT email,email_ciphertext,email_lookup_hash,email_key_version FROM players WHERE id=?").bind(payload.user.id).first();
    expect(stored.email).toBeNull();
    expect(stored.email_ciphertext).toMatch(/^v1\./);
    expect(stored.email_ciphertext).not.toContain(email);
    expect(stored.email_lookup_hash).toBeTruthy();
    expect(stored.email_key_version).toBe(1);
  });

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
    const shopData = await shop.json();
    expect(shopData.rhythmPoints).toBe(70);
    expect(shopData.items).toHaveLength(20);
    expect(shopData.items.filter((item) => item.type === 'color')).toHaveLength(12);
    expect(shopData.items.filter((item) => item.type === 'accessory')).toHaveLength(8);

    const practiceReward = () => api('/api/progress/practice', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: json({ points: 8 }) });
    for (let i = 0; i < 5; i++) expect((await practiceReward()).status).toBe(200);
    const capped = await practiceReward();
    expect((await capped.json()).pointsAwarded).toBe(0);
    expect((await api('/api/progress', { headers: { Cookie: cookie } })).status).toBe(200);
    const afterPractice = await api('/api/progress', { headers: { Cookie: cookie } });
    expect((await afterPractice.json()).rhythmPoints).toBe(110);

    const accessoryBuy = await api('/api/shop/buy', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: json({ item: 'acc_star' }) });
    expect(accessoryBuy.status).toBe(200);
    expect((await accessoryBuy.json()).rhythmPoints).toBe(20);
    const accessoryEquip = await api('/api/shop/equip', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: json({ item: 'acc_star' }) });
    expect(accessoryEquip.status).toBe(200);
    const accessoryEquipped = await accessoryEquip.json();
    expect(accessoryEquipped.selectedAccessory).toBe('acc_star');
    expect(accessoryEquipped.selectedColor).toBe('cup_mint');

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
    expect((await login.json()).progress.rhythmPoints).toBe(20);
  });


  it("allows nine failed logins and rate-limits the tenth for a short cooldown", async () => {
    const username = "limit_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const password = "Rhythm-Tea-2026!";
    const registered = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username, password }),
    });
    expect(registered.status).toBe(201);

    for (let attempt = 1; attempt <= 9; attempt++) {
      const response = await api("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: json({ identifier: username, password: "Definitely-wrong-1" }),
      });
      expect(response.status).toBe(401);
      expect((await response.json()).error).toBe("credentials_invalid");
    }

    const tenth = await api("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ identifier: username, password: "Definitely-wrong-1" }),
    });
    expect(tenth.status).toBe(429);
    expect((await tenth.json()).error).toBe("rate_limited");

    const blockedRows = await env.DB.prepare(
      "SELECT attempts, blocked_until FROM login_attempts WHERE attempts = 10 AND blocked_until IS NOT NULL"
    ).all();
    expect(blockedRows.results.some((row) =>
      Date.parse(row.blocked_until) - Date.now() > 0 &&
      Date.parse(row.blocked_until) - Date.now() <= 2 * 60 * 1000)).toBe(true);
  });

  it("does not count a successful registration as a failed attempt", async () => {
    const username = "fresh_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const before = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts").first();
    const response = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    expect(response.status).toBe(201);
    const after = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts").first();
    expect(Number(after.n)).toBe(Number(before.n));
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
  it("imports guest progress and shop state during registration without re-awarding points", async () => {
    const username = "guest_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const guestProgress = {
      planets: [{ stage: 1, stars: 3 }, { stage: 2, stars: 2 }],
      rhythmPoints: 125,
      ownedItems: ["cup_mint", "acc_star"],
      selectedColor: "cup_mint",
      selectedAccessory: "acc_star",
    };
    const registered = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, password: "Rhythm-Tea-2026!", guestProgress }),
    });
    expect(registered.status).toBe(201);
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    const payload = await registered.json();
    expect(payload.progress.rhythmPoints).toBe(125);
    expect(payload.progress.unlockedStage).toBe(3);
    expect(payload.progress.planets).toEqual([{ stage: 1, stars: 3, attempts: 1 }, { stage: 2, stars: 2, attempts: 1 }]);
    expect(payload.progress.teas).toEqual([1, 2]);
    const shop = await api("/api/shop", { headers: { Cookie: cookie } });
    const shopData = await shop.json();
    expect(shopData.rhythmPoints).toBe(125);
    expect(shopData.ownedItems).toEqual(["cup_mint", "acc_star"]);
    expect(shopData.selectedColor).toBe("cup_mint");
    expect(shopData.selectedAccessory).toBe("acc_star");
  });

  it("keeps guest conversion and separate accounts isolated", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const first = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username: "first_" + suffix, password: "Rhythm-Tea-2026!", guestProgress: {
        planets: [{ stage: 3, stars: 2 }], rhythmPoints: 47, ownedItems: ["cup_rose"], selectedColor: "cup_rose",
      } }),
    });
    const second = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username: "second_" + suffix, password: "Rhythm-Tea-2026!" }),
    });
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const firstCookie = first.headers.get("Set-Cookie")?.split(";")[0];
    const secondCookie = second.headers.get("Set-Cookie")?.split(";")[0];
    const firstProgress = await (await api("/api/progress", { headers: { Cookie: firstCookie } })).json();
    const secondProgress = await (await api("/api/progress", { headers: { Cookie: secondCookie } })).json();
    expect(firstProgress.rhythmPoints).toBe(47);
    expect(firstProgress.planets).toEqual([{ stage: 3, stars: 2, attempts: 1 }]);
    expect(secondProgress.rhythmPoints).toBe(0);
    expect(secondProgress.planets).toEqual([]);
    const secondShop = await (await api("/api/shop", { headers: { Cookie: secondCookie } })).json();
    expect(secondShop.ownedItems).toEqual([]);
  });

  it("keeps guest and signed-in browser profiles separate when switching accounts", async () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    const values = new Map();
    const storage = {
      getItem(key) { return values.has(key) ? values.get(key) : null; },
      setItem(key, value) { values.set(key, String(value)); },
      removeItem(key) { values.delete(key); },
    };
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
    try {
      const { store } = await import("../public/js/i18n.js?profile-scope-test");
      store.setProfileScope("guest");
      store.set("rp", 123);
      store.set("won1", 3);
      store.set("ownedItems", JSON.stringify(["cup_mint"]));
      store.set("name", "GuestPlayer");
      store.set("openAll", "1");

      store.setProfileScope("account:alpha");
      expect(store.get("rp")).toBeNull();
      expect(store.get("won1")).toBeNull();
      expect(store.get("name")).toBeNull();
      expect(store.get("openAll")).toBeNull();
      store.set("rp", 5);
      store.set("ownedItems", "[]");
      store.set("name", "AlphaPlayer");

      store.setProfileScope("account:beta");
      expect(store.get("rp")).toBeNull();
      store.set("rp", 2);

      store.setProfileScope("account:alpha");
      expect(store.get("rp")).toBe("5");
      expect(store.get("ownedItems")).toBe("[]");
      expect(store.get("name")).toBe("AlphaPlayer");
      store.setProfileScope("guest");
      expect(store.get("rp")).toBe("123");
      expect(store.get("won1")).toBe("3");
      expect(store.get("ownedItems")).toBe(JSON.stringify(["cup_mint"]));
      expect(store.get("name")).toBe("GuestPlayer");
      expect(store.get("openAll")).toBe("1");
    } finally {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else delete globalThis.localStorage;
    }
  });

  it("saves personal settings to the account and keeps accounts isolated", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const register = async (username) => api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    const first = await register("settings_a_" + suffix);
    const second = await register("settings_b_" + suffix);
    const firstCookie = first.headers.get("Set-Cookie")?.split(";")[0];
    const secondCookie = second.headers.get("Set-Cookie")?.split(";")[0];

    const save = await api("/api/profile/settings", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: firstCookie },
      body: json({ settings: { level: 6, meter: "7/8", bars: 4, bpm: 90, lag: 0.125, tutorial: "done", name: "Student A" } }),
    });
    expect(save.status).toBe(200);
    const restored = await api("/api/progress", { headers: { Cookie: firstCookie } });
    expect((await restored.json()).settings).toMatchObject({
      level: 6, meter: "7/8", bars: 4, bpm: 90, lag: 0.125, tutorial: "done", name: "Student A",
    });

    const partial = await api("/api/profile/settings", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: firstCookie },
      body: json({ settings: { bpm: 55 } }),
    });
    expect(partial.status).toBe(200);
    const merged = await (await api("/api/progress", { headers: { Cookie: firstCookie } })).json();
    expect(merged.settings).toMatchObject({ level: 6, meter: "7/8", bars: 4, bpm: 55, name: "Student A" });

    const other = await (await api("/api/progress", { headers: { Cookie: secondCookie } })).json();
    expect(other.settings).toEqual({});
    const invalid = await api("/api/profile/settings", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: firstCookie },
      body: json({ settings: { bpm: 999 } }),
    });
    expect(invalid.status).toBe(400);
  });

  it("rejects oversized registration bodies even without a Content-Length header", async () => {
    const response = await api("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ username: "oversized", password: "Rhythm-Tea-2026!", padding: "x".repeat(13000) }),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("invalid_request");
  });

  it("treats malformed session cookies as signed out and prevents API caching", async () => {
    const response = await api("/api/auth/me", {
      headers: { Cookie: "__Host-ta_te_session=%" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect((await response.json()).user).toBeNull();
  });

  it("allows a username change only after password confirmation and keeps the account identity", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const password = "Rhythm-Tea-2026!";
    const registered = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username: "old_" + suffix, password }),
    });
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    const user = (await registered.json()).user;

    const wrongPassword = await api("/api/profile/username", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ username: "new_" + suffix, password: "Wrong-password-1" }),
    });
    expect(wrongPassword.status).toBe(401);

    const changed = await api("/api/profile/username", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ username: "new_" + suffix, password }),
    });
    expect(changed.status).toBe(200);
    expect((await changed.json()).username).toBe("new_" + suffix);

    const me = await (await api("/api/auth/me", { headers: { Cookie: cookie } })).json();
    expect(me.user.id).toBe(user.id);
    expect(me.user.username).toBe("new_" + suffix);
    const oldLogin = await api("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ identifier: "old_" + suffix, password }),
    });
    expect(oldLogin.status).toBe(401);
    const newLogin = await api("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ identifier: "new_" + suffix, password }),
    });
    expect(newLogin.status).toBe(200);
  });


  it("restricts the open-all-stars override to teacher accounts", async () => {
    const username = "stars_" + crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const registered = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    expect(registered.status).toBe(201);
    const account = await registered.json();
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    const setting = (value) => api("/api/profile/settings", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ settings: { openAll: value } }),
    });
    expect((await setting("1")).status).toBe(403);
    const skipped = await api("/api/progress/complete", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ stage: 3, accuracy: 0.99, turns: 4 }),
    });
    expect(skipped.status).toBe(403);
    await env.DB.prepare("INSERT INTO teacher_roles (player_id) VALUES (?)").bind(account.user.id).run();
    expect((await setting("1")).status).toBe(200);
    const teacherStage = await api("/api/progress/complete", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ stage: 3, accuracy: 0.99, turns: 4 }),
    });
    expect(teacherStage.status).toBe(200);
  });


  it("verifies email challenges and resets passwords without retaining old sessions", async () => {
    const username = "mail_" + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const email = username + "@example.com";
    const password = "Rhythm-Tea-2026!";
    const registered = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, email, password }),
    });
    expect(registered.status).toBe(201);
    const payload = await registered.json();
    expect(payload.user.emailVerified).toBe(false);
    expect(payload.emailServiceConfigured).toBe(false);
    expect(payload.emailVerificationSent).toBe(false);
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    const hashToken = async (token) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))), b => b.toString(16).padStart(2, "0")).join("");

    const verifyToken = crypto.randomUUID().replaceAll("-", "").padEnd(64, "a");
    await env.DB.prepare("INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at) VALUES (?,?,?,'verify',?)")
      .bind(await hashToken(verifyToken), payload.user.id, email, new Date(Date.now()+86400000).toISOString()).run();
    const verify = await api("/api/auth/verify-email",{method:"POST",headers:{"Content-Type":"application/json"},body:json({token:verifyToken})});
    expect(verify.status).toBe(200);
    const reusedVerify = await api("/api/auth/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: json({ token: verifyToken }) });
    expect(reusedVerify.status).toBe(400);
    expect((await reusedVerify.json()).error).toBe("verification_invalid");
    const player = await env.DB.prepare("SELECT email_verified FROM players WHERE id=?").bind(payload.user.id).first();
    expect(player.email_verified).toBe(1);
    const emailLogin = await api("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ identifier: email, password }),
    });
    expect(emailLogin.status).toBe(200);

    const recoveryToken = crypto.randomUUID().replaceAll("-", "").padEnd(64, "b");
    await env.DB.prepare("INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at) VALUES (?,?,?,'recovery',?)")
      .bind(await hashToken(recoveryToken), payload.user.id, email, new Date(Date.now()+1800000).toISOString()).run();
    const reset = await api("/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ token: recoveryToken, password: "New-Rhythm-Password-2026!" }),
    });
    expect(reset.status).toBe(200);
    const oldSession = await api("/api/auth/me", { headers: { Cookie: cookie } });
    expect((await oldSession.json()).user).toBeNull();
    const newLogin = await api("/api/auth/login", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ identifier: username, password: "New-Rhythm-Password-2026!" }),
    });
    expect(newLogin.status).toBe(200);
    const replay = await api("/api/auth/password-reset/complete", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ token: recoveryToken, password: "Another-Rhythm-Password-2026!" }),
    });
    expect(replay.status).toBe(400);
  });


});


describe("email vault configuration safeguards", () => {
  it("returns a clear unavailable response for email login when the vault key is missing", async () => {
    const noVaultEnv = Object.assign(Object.create(env), { EMAIL_VAULT_KEY: undefined });
    const response = await handleAccountApi(new Request("https://ta-te.test/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ identifier: "learner@example.com", password: "correct-horse-battery" }),
    }), noVaultEnv);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toBe("email_security_unavailable");
  });

  it("does not start password recovery when the vault key is missing", async () => {
    const noVaultEnv = Object.assign(Object.create(env), {
      EMAIL_VAULT_KEY: undefined,
      GMAIL_CLIENT_ID: "client-id",
      GMAIL_CLIENT_SECRET: "client-secret",
      GMAIL_REFRESH_TOKEN: "refresh-token",
      GMAIL_FROM: "tate.netpage@gmail.com",
    });
    const response = await handleAccountApi(new Request("https://ta-te.test/api/auth/password-reset/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ email: "learner@example.com" }),
    }), noVaultEnv);
    expect(response.status).toBe(503);
    expect((await response.json()).error).toBe("email_security_unavailable");
  });
});


describe("registration rate limiting", () => {
  it("limits account creation by source IP even when usernames change", async () => {
    const ip = "198.51.100.77";
    let blocked = null;
    for (let i = 0; i < 11; i++) {
      const response = await api("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip, "X-Test-Client": "registration-limit-test" },
        body: json({
          username: "limited_" + i + "_" + crypto.randomUUID().replaceAll("-", "").slice(0, 5),
          password: "Rhythm-Tea-2026!",
        }),
      });
      if (response.status === 429) {
        blocked = response;
        break;
      }
      expect(response.status).toBe(201);
    }
    expect(blocked).not.toBeNull();
    expect(blocked.headers.get("Retry-After")).toBe("60");
  });
});


describe("scheduled account data cleanup", () => {
  it("removes expired sessions and email challenges but retains current records", async () => {
    const username = "cleanup_" + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const playerId = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO players (id, username, email, email_verified, password_hash, password_salt) VALUES (?, ?, NULL, 0, ?, ?)")
      .bind(playerId, username, "test-password-hash", "test-password-salt").run();
    const expired = new Date(Date.now() - 60_000).toISOString();
    const future = new Date(Date.now() + 60 * 60_000).toISOString();
    const expiredSession = "a".repeat(64);
    const activeSession = "b".repeat(64);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)").bind(expiredSession, playerId, expired),
      env.DB.prepare("INSERT INTO sessions (token_hash, player_id, expires_at) VALUES (?, ?, ?)").bind(activeSession, playerId, future),
      env.DB.prepare("INSERT INTO email_challenges (token_hash, player_id, email, purpose, expires_at) VALUES (?, ?, ?, 'verify', ?)").bind("c".repeat(64), playerId, "old@example.com", expired),
      env.DB.prepare("INSERT INTO email_challenges (token_hash, player_id, email, purpose, expires_at) VALUES (?, ?, ?, 'verify', ?)").bind("d".repeat(64), playerId, "current@example.com", future),
    ]);
    const removed = await purgeExpiredAccountData(env);
    expect(removed.sessions).toBeGreaterThanOrEqual(1);
    expect(removed.emailChallenges).toBeGreaterThanOrEqual(1);
    const sessions = await env.DB.prepare("SELECT token_hash FROM sessions WHERE player_id=?").bind(playerId).all();
    const challenges = await env.DB.prepare("SELECT token_hash FROM email_challenges WHERE player_id=?").bind(playerId).all();
    expect(sessions.results.map(x => x.token_hash)).toContain(activeSession);
    expect(sessions.results.map(x => x.token_hash)).not.toContain(expiredSession);
    expect(challenges.results.map(x => x.token_hash)).toContain("d".repeat(64));
    expect(challenges.results.map(x => x.token_hash)).not.toContain("c".repeat(64));
  });
});


describe("unverified email ownership", () => {
  it("does not let an unverified registration squat on an email address", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 10);
    const email = "claim-" + suffix + "@example.com";
    const accountEnv = Object.assign(Object.create(env), {
      EMAIL_VAULT_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    });
    let syntheticIp = 1;
    const registerWithEmail = (username) => handleAccountApi(new Request("https://ta-te.test/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2." + syntheticIp++ },
      body: json({
        username, email, password: "Rhythm-Tea-2026!",
        termsAccepted: true, privacyAcknowledged: true, agePermissionConfirmed: true,
      }),
    }), accountEnv);

    const first = await registerWithEmail("cf_" + suffix);
    expect(first.status).toBe(201);
    const firstUser = (await first.json()).user;
    const second = await registerWithEmail("cs_" + suffix);
    expect(second.status).toBe(201);
    const secondUser = (await second.json()).user;

    const lookupHash = await emailLookupHash(accountEnv, email);
    const firstToken = "a".repeat(64);
    const secondToken = "b".repeat(64);
    const firstTokenHash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(firstToken)))]
      .map((value) => value.toString(16).padStart(2, "0")).join("");
    const secondTokenHash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secondToken)))]
      .map((value) => value.toString(16).padStart(2, "0")).join("");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at,email_ciphertext,email_lookup_hash,email_key_version) VALUES (?,?,NULL,'verify',?,?,?,1)")
        .bind(firstTokenHash, firstUser.id, expiresAt, await encryptEmail(accountEnv, email, "email_challenges:" + firstTokenHash), lookupHash),
      env.DB.prepare("INSERT INTO email_challenges (token_hash,player_id,email,purpose,expires_at,email_ciphertext,email_lookup_hash,email_key_version) VALUES (?,?,NULL,'verify',?,?,?,1)")
        .bind(secondTokenHash, secondUser.id, expiresAt, await encryptEmail(env, email, "email_challenges:" + secondTokenHash), lookupHash),
    ]);

    const verify = (token) => handleAccountApi(new Request("https://ta-te.test/api/auth/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ token }),
    }), accountEnv);
    expect((await verify(firstToken)).status).toBe(200);
    const secondVerification = await verify(secondToken);
    expect(secondVerification.status).toBe(400);
    expect((await secondVerification.json()).error).toBe("verification_invalid");

    const rows = await env.DB.prepare("SELECT id,email_verified FROM players WHERE id IN (?,?)")
      .bind(firstUser.id, secondUser.id).all();
    expect(rows.results.filter((row) => row.email_verified === 1)).toHaveLength(1);
    expect(rows.results).toHaveLength(2);
  });
});
