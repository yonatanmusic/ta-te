import { describe, it, expect } from "vitest";
import { purgeExpiredRecordings } from "../src/recordings.js";

function fakeEnv(rows, reservationRows = []) {
  const deletedRows = [];
  const deletedReservations = [];
  const env = {
    SUPABASE_URL: "https://storage.example.test",
    SUPABASE_SECRET_KEY: "x",
    SUPABASE_BUCKET: "student-recordings",
    DB: {
      prepare(sql) {
        return {
          bind(...values) {
            if (sql.includes("recording_upload_reservations") && sql.startsWith("SELECT")) return { all: async () => ({ results: reservationRows }) };
            if (sql.startsWith("SELECT")) return { all: async () => ({ results: rows }) };
            if (sql.startsWith("DELETE")) return {
              run: async () => {
                if (sql.includes("recording_upload_reservations")) deletedReservations.push(values[0]);
                else deletedRows.push(values[0]);
                return { meta: { changes: 1 } };
              },
            };
            throw new Error("unexpected_sql");
          },
        };
      },
    },
  };
  return { env, deletedRows, deletedReservations };
}

describe("recording retention cleanup", () => {
  it("removes metadata only after the private storage object is deleted", async () => {
    const rows = [
      { id: "recording-ok", storage_path: "class/assignment/student/ok.webm" },
      { id: "recording-failed", storage_path: "class/assignment/student/failed.webm" },
    ];
    const { env, deletedRows } = fakeEnv(rows);
    const fetcher = async (url, options) => {
      expect(options.method).toBe("DELETE");
      return url.endsWith("/failed.webm")
        ? new Response("storage unavailable", { status: 503 })
        : new Response(null, { status: 204 });
    };

    const result = await purgeExpiredRecordings(env, fetcher);
    expect(result).toEqual({ deleted: 1, failed: 1, skipped: false });
    expect(deletedRows).toEqual(["recording-ok"]);
  });

  it("retries expired in-flight reservations and only releases their quota after object deletion", async () => {
    const { env, deletedReservations } = fakeEnv([], [
      { id: "reservation-ok", storage_path: "class/assignment/student/orphan.webm" },
      { id: "reservation-failed", storage_path: "class/assignment/student/stuck.webm" },
    ]);
    const fetcher = async (url, options) => {
      expect(options.method).toBe("DELETE");
      return url.endsWith("/stuck.webm")
        ? new Response("storage unavailable", { status: 503 })
        : new Response(null, { status: 204 });
    };
    const result = await purgeExpiredRecordings(env, fetcher);
    expect(result).toEqual({ deleted: 0, failed: 1, skipped: false });
    expect(deletedReservations).toEqual(["reservation-ok"]);
  });

  it("reports a skipped cleanup when storage credentials are absent", async () => {
    const { env } = fakeEnv([]);
    delete env.SUPABASE_SECRET_KEY;
    const result = await purgeExpiredRecordings(env);
    expect(result).toEqual({ deleted: 0, skipped: true });
  });
});
