import { env, exports } from "cloudflare:workers";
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
      body: json({ settings: { level: 6, meter: "7/8", bars: 4, bpm: 90, lag: 0.125, tutorial: "done", openAll: "1", name: "Student A" } }),
    });
    expect(save.status).toBe(200);
    const restored = await api("/api/progress", { headers: { Cookie: firstCookie } });
    expect((await restored.json()).settings).toMatchObject({
      level: 6, meter: "7/8", bars: 4, bpm: 90, lag: 0.125, tutorial: "done", openAll: "1", name: "Student A",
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

  it("treats malformed session cookies as signed out", async () => {
    const response = await api("/api/auth/me", {
      headers: { Cookie: "__Host-ta_te_session=%" },
    });
    expect(response.status).toBe(200);
    expect((await response.json()).user).toBeNull();
  });


  it("supports teacher username requests with explicit student approval and revocation", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const password = "Rhythm-Tea-2026!";
    const register = async (username) => api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, password }),
    });
    const teacherResponse = await register("teacher_" + suffix);
    const studentResponse = await register("student_" + suffix);
    const otherResponse = await register("other_" + suffix);
    expect(teacherResponse.status).toBe(201);
    expect(studentResponse.status).toBe(201);
    expect(otherResponse.status).toBe(201);
    const teacherCookie = teacherResponse.headers.get("Set-Cookie")?.split(";")[0];
    const studentCookie = studentResponse.headers.get("Set-Cookie")?.split(";")[0];
    const otherCookie = otherResponse.headers.get("Set-Cookie")?.split(";")[0];
    const teacher = (await teacherResponse.json()).user;
    const student = (await studentResponse.json()).user;

    const denied = await api("/api/teacher/students", { headers: { Cookie: teacherCookie } });
    expect(denied.status).toBe(403);
    await env.DB.prepare("INSERT INTO teacher_roles (player_id) VALUES (?)").bind(teacher.id).run();

    const request = await api("/api/teacher/link-requests", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: teacherCookie },
      body: json({ username: student.username }),
    });
    expect(request.status).toBe(201);
    const requestId = (await request.json()).request.id;

    const pending = await api("/api/student/links", { headers: { Cookie: studentCookie } });
    const pendingData = await pending.json();
    expect(pendingData.requests).toHaveLength(1);
    expect(pendingData.requests[0].username).toBe(teacher.username);

    const saveName = await api("/api/profile/settings", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: json({ settings: { name: "Student Display" } }),
    });
    expect(saveName.status).toBe(200);

    const approved = await api("/api/student/link-requests/" + requestId, {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: json({ decision: "approve" }),
    });
    expect(approved.status).toBe(200);

    const students = await (await api("/api/teacher/students", { headers: { Cookie: teacherCookie } })).json();
    expect(students.students).toHaveLength(1);
    expect(students.students[0]).toMatchObject({
      id: student.id, username: student.username, displayName: "Student Display",
    });

    const privateView = await api("/api/teacher/students/" + student.id, { headers: { Cookie: otherCookie } });
    expect(privateView.status).toBe(403);
    const detail = await api("/api/teacher/students/" + student.id, { headers: { Cookie: teacherCookie } });
    expect(detail.status).toBe(200);
    const detailData = await detail.json();
    expect(detailData.student.displayName).toBe("Student Display");
    expect(detailData.progress.settings).toBeUndefined();

    const studentCannotUseTeacherApi = await api("/api/teacher/students", { headers: { Cookie: studentCookie } });
    expect(studentCannotUseTeacherApi.status).toBe(403);

    const studentUnlink = await api("/api/student/links/" + students.students[0].linkId, {
      method: "DELETE", headers: { Cookie: studentCookie },
    });
    expect(studentUnlink.status).toBe(200);
    const afterUnlink = await api("/api/teacher/students", { headers: { Cookie: teacherCookie } });
    expect((await afterUnlink.json()).students).toHaveLength(0);
  });

  it("supports one-time teacher invitation codes but still requires student approval", async () => {
    const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const password = "Rhythm-Tea-2026!";
    const register = async (username) => api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, password }),
    });
    const teacherResponse = await register("it_t_" + suffix);
    const studentResponse = await register("it_s_" + suffix);
    const secondStudentResponse = await register("it_o_" + suffix);
    const teacherCookie = teacherResponse.headers.get("Set-Cookie")?.split(";")[0];
    const studentCookie = studentResponse.headers.get("Set-Cookie")?.split(";")[0];
    const secondCookie = secondStudentResponse.headers.get("Set-Cookie")?.split(";")[0];
    const teacher = (await teacherResponse.json()).user;
    await env.DB.prepare("INSERT INTO teacher_roles (player_id) VALUES (?)").bind(teacher.id).run();

    const created = await api("/api/teacher/invites", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: teacherCookie }, body: "{}",
    });
    expect(created.status).toBe(201);
    const { code } = await created.json();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);

    const submitted = await api("/api/student/link-invites", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: json({ code: code.toLowerCase() }),
    });
    expect(submitted.status).toBe(201);
    const requestId = (await submitted.json()).request.id;
    expect((await (await api("/api/student/links", { headers: { Cookie: studentCookie } })).json()).requests).toHaveLength(1);

    const reused = await api("/api/student/link-invites", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: secondCookie },
      body: json({ code }),
    });
    expect(reused.status).toBe(404);

    const approved = await api("/api/student/link-requests/" + requestId, {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: studentCookie },
      body: json({ decision: "approve" }),
    });
    expect(approved.status).toBe(200);
    const students = await (await api("/api/teacher/students", { headers: { Cookie: teacherCookie } })).json();
    expect(students.students).toHaveLength(1);

    const teacherUnlink = await api("/api/teacher/links/" + students.students[0].linkId, {
      method: "DELETE", headers: { Cookie: teacherCookie },
    });
    expect(teacherUnlink.status).toBe(200);
    expect((await (await api("/api/teacher/students", { headers: { Cookie: teacherCookie } })).json()).students).toHaveLength(0);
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
  it("rate-limits repeated invalid teacher invitation codes", async () => {
    const username = "invlim_" + crypto.randomUUID().replaceAll("-", "").slice(0, 8);
    const registered = await api("/api/auth/register", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: json({ username, password: "Rhythm-Tea-2026!" }),
    });
    expect(registered.status).toBe(201);
    const cookie = registered.headers.get("Set-Cookie")?.split(";")[0];
    for (let attempt = 1; attempt <= 9; attempt++) {
      const response = await api("/api/student/link-invites", {
        method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
        body: json({ code: "BAD" }),
      });
      expect(response.status).toBe(400);
    }
    const blocked = await api("/api/student/link-invites", {
      method: "POST", headers: { "Content-Type": "application/json", Cookie: cookie },
      body: json({ code: "BAD" }),
    });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error).toBe("rate_limited");
  });

});
