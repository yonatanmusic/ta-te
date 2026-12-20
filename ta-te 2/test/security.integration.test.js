import { exports } from "cloudflare:workers";
import { describe, it, expect } from "vitest";

describe("Ta-Te response security headers", () => {
  it("applies baseline security headers to API responses", async () => {
    const response = await exports.default.fetch(new Request("https://ta-te.test/api/not-found"));
    expect(response.status).toBe(404);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(response.headers.get("X-Frame-Options")).toBe("DENY");
    expect(response.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("Permissions-Policy")).toContain("microphone=(self)");
    expect(response.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    expect(response.headers.get("Content-Security-Policy-Report-Only")).toContain("default-src 'self'");
    expect(response.headers.get("Content-Security-Policy")).toBeNull();
  });

  it("includes HSTS so browsers enforce HTTPS for the deployed site", async () => {
    const response = await exports.default.fetch(new Request("http://ta-te.test/api/not-found"));
    expect(response.headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
  });
});
