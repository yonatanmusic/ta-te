import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
    }),
  ],
  test: {
    include: ["test/room.integration.test.js", "test/account.integration.test.js"],
    fileParallelism: false,
    maxWorkers: 1,
  },
});
