import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "**/*.spec.ts",
  timeout: 120_000,
  use: {
    baseURL: process.env.TEST_BASE_URL || "http://localhost:3000",
    channel: "chrome",
    headless: true,
    launchOptions: {
      args: ["--headless=new"],
    },
  },
});
