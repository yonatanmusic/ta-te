import { env, exports } from "cloudflare:workers";
import { runDurableObjectAlarm } from "cloudflare:test";
import { describe, it, expect } from "vitest";

const json = (value) => JSON.stringify(value);

function waitFor(socket, predicate, timeout = 8000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.removeEventListener("message", onMessage);
      reject(new Error("Timed out waiting for the expected room state"));
    }, timeout);
    const onMessage = (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch { return; }
      if (!predicate(message)) return;
      clearTimeout(timer);
      socket.removeEventListener("message", onMessage);
      resolve(message);
    };
    socket.addEventListener("message", onMessage);
  });
}

async function connect(path) {
  const response = await exports.default.fetch(`https://ta-te.test${path}`, {
    headers: { Upgrade: "websocket" },
  });
  expect(response.status).toBe(101);
  expect(response.webSocket).toBeTruthy();
  response.webSocket.accept();
  return response.webSocket;
}

function disconnect(socket) {
  return new Promise((resolve) => {
    if (socket.readyState === WebSocket.CLOSED) return resolve();
    socket.addEventListener("close", resolve, { once: true });
    socket.close(1000, "simulation disconnect");
  });
}

describe("Ta-Te multiplayer Durable Object integration", () => {
  it("rejects oversized room creation payloads before allocating a Durable Object", async () => {
    const response = await exports.default.fetch("https://ta-te.test/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ padding: "x".repeat(5000) }),
    });
    expect(response.status).toBe(413);
    expect((await response.json()).error).toBe("request_too_large");
  });

  it("rejects malformed room settings instead of silently creating a default room", async () => {
    const response = await exports.default.fetch("https://ta-te.test/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ types: "say" }),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("room_settings_invalid");
  });

  it("runs a 60-player room through rounds, disconnects, reconnects, scoring and cleanup", async () => {
    const created = await exports.default.fetch("https://ta-te.test/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json({ teams: 4, level: 8, meter: "7/8", bars: 2, bpm: 88, rounds: 1, types: ["match", "build"] }),
    });
    expect(created.status).toBe(200);
    const { code, token: hostToken } = await created.json();

    const host = await connect(`/api/rooms/${code}/ws?role=host&token=${hostToken}`);
    const clients = [];
    const tokens = [];
    for (let i = 0; i < 60; i++) {
      const token = i.toString(16).padStart(24, "0");
      tokens.push(token);
      clients.push(await connect(`/api/rooms/${code}/ws?role=player&token=${token}&name=p${i}`));
    }

    // The host's first question snapshot includes the full lobby roster.
    const firstWait = waitFor(host, (state) => state.phase === "question" && state.kind === "match");
    host.send(json({ type: "start" }));
    const first = await firstWait;
    const initialTeams = new Map(first.players.map((p) => [p.name, p.team]));
    const counts = [0, 0, 0, 0];
    for (const team of initialTeams.values()) counts[team]++;
    expect(counts).toEqual([15, 15, 15, 15]);

    const correctChoice = first.options.findIndex((option) => json(option) === json(first.pattern));
    expect(correctChoice).toBeGreaterThanOrEqual(0);
    const firstFiveWait = waitFor(host, (state) => state.phase === "question" && state.answered >= 5);
    for (let i = 0; i < 5; i++) clients[i].send(json({ type: "answer", step: first.step, choice: correctChoice }));
    await firstFiveWait;
    await Promise.all(clients.slice(0, 5).map(disconnect));

    const firstRevealWait = waitFor(host, (state) => state.phase === "reveal" && state.kind === "match");
    for (let i = 5; i < 60; i++) clients[i].send(json({ type: "answer", step: first.step, choice: correctChoice }));
    const revealed = await firstRevealWait;
    expect(revealed.scores).toHaveLength(4);
    expect(revealed.scores.every((score) => score > 0)).toBe(true);

    const secondQuestionWait = waitFor(host, (state) => state.phase === "question" && state.kind === "build");
    host.send(json({ type: "next" }));
    const second = await secondQuestionWait;

    const rejoined = [];
    for (let i = 0; i < 2; i++) {
      const socket = await connect(`/api/rooms/${code}/ws?role=player&token=${tokens[i]}&name=p${i}`);
      const state = await waitFor(socket, (message) => message.phase === "question" && message.kind === "build");
      expect(state.you.team).toBe(initialTeams.get(`p${i}`));
      rejoined.push(socket);
    }

    const active = [...clients.slice(5), ...rejoined];
    expect(active).toHaveLength(57);
    const secondRevealWait = waitFor(host, (state) => state.phase === "reveal" && state.kind === "build");
    for (const socket of active) {
      socket.send(json({ type: "answer", step: second.step, pattern: second.pattern }));
    }
    const finalState = await secondRevealWait;
    expect(finalState.scores).toHaveLength(4);
    expect(finalState.scores.every((score) => score >= 0)).toBe(true);

    const doneWait = waitFor(host, (state) => state.phase === "done");
    host.send(json({ type: "end" }));
    await doneWait;

    const room = env.ROOMS.get(env.ROOMS.idFromName(code));
    await runDurableObjectAlarm(room);
    const expired = await exports.default.fetch(`https://ta-te.test/api/rooms/${code}`);
    expect(expired.status).toBe(404);

    await Promise.all([...clients.slice(5), ...rejoined, host].map((socket) =>
      socket.readyState === WebSocket.CLOSED ? Promise.resolve() : disconnect(socket)));
  }, 30000);
});
