import { env } from "cloudflare:workers";
import { describe, it, expect } from "vitest";
import { decryptEmail, emailLookupHash, encryptEmail, normalizeEmail } from "../src/email-vault.js";

describe("email vault cryptography", () => {
  it("normalizes, encrypts, and decrypts email addresses with authenticated context", async () => {
    const email = " Student.Example@Example.COM ";
    expect(normalizeEmail(email)).toBe("student.example@example.com");
    const context = "players:test-player";
    const ciphertext = await encryptEmail(env, email, context);
    expect(ciphertext).toMatch(/^v1\./);
    expect(ciphertext).not.toContain("student.example@example.com");
    expect(await decryptEmail(env, ciphertext, context)).toBe("student.example@example.com");
    expect(await emailLookupHash(env, email)).toBe(await emailLookupHash(env, "student.example@example.com"));
  });

  it("rejects ciphertext moved to another record or modified", async () => {
    const ciphertext = await encryptEmail(env, "student@example.com", "players:one");
    await expect(decryptEmail(env, ciphertext, "players:two")).rejects.toThrow();
    const parts = ciphertext.split(".");
    const bytes = parts[2].split("");
    // Change a significant base64url character; the final character can contain
    // unused padding bits, so changing it may decode to the original bytes.
    bytes[0] = bytes[0] === "A" ? "B" : "A";
    await expect(decryptEmail(env, parts[0] + "." + parts[1] + "." + bytes.join(""), "players:one")).rejects.toThrow();
  });
});
