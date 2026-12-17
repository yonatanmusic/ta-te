import { describe, it, expect } from "vitest";
import { purgeExpiredRecordings } from "../src/recordings.js";

function fakeEnv(rows) {
  const deletedRows = [];
  const env = {
    SUPABASE_URL: "https://storage.example.test",
    SUPABASE_SECRET_KEY: "x",
    SUPABASE_BUCKET: "student-recordings",
    DB: {
      prepare(sql) {
        return {
          bind(...values) {
            if (sql.startsWith("SELECT")) return { all: async () => ({ results: rows }) };
            if (sql.startsWith("DELETE")) return {
              run: async () => {
                deletedRows.push(values[0]);
                return { meta: { changes: 1 } };
              },
            };
            throw new Error("unexpected_sql");
          },
        };
      },
    },
  };
  return { env, deletedRows };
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

  it("reports a skipped cleanup when storage credentials are absent", async () => {
    const { env } = fakeEnv([]);
    delete env.SUPABASE_SECRET_KEY;
    const result = await purgeExpiredRecordings(env);
    expect(result).toEqual({ deleted: 0, skipped: true });
  });
});
