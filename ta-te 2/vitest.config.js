import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations("./migrations");
      return {
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: { bindings: { TEST_MIGRATIONS: migrations, EMAIL_VAULT_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", TESTING: "1", ENVIRONMENT: "test" } },
      };
    }),
  ],
  test: {
    include: ["test/room.integration.test.js", "test/account.integration.test.js", "test/education.integration.test.js", "test/email.test.js", "test/email-vault.test.js", "test/security.integration.test.js", "test/push.integration.test.js", "test/recordings.test.js"],
    setupFiles: ["./test/apply-migrations.js"],
    fileParallelism: false,
    maxWorkers: 1,
  },
});
