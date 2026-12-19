import { defineConfig, devices } from "@playwright/test";

const ADMIN_SPECS = /admin-(management|books-music)\.spec\.ts/;
// 仅依赖桌面流程（认证会话、权限拦截、人物／歌曲路径），无需在手机／平板重复跑 3 遍。
const DESKTOP_ONLY_SPECS = /(auth-session|auth-confirm-hash|admin-access|people-songs-journeys)\.spec\.ts/;
const PHONE_ONLY_SPECS = /mobile-tap-targets\.spec\.ts/;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:3000",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "phone",
      testIgnore: [ADMIN_SPECS, DESKTOP_ONLY_SPECS],
      use: { ...devices["iPhone 13"], browserName: "chromium" },
    },
    {
      name: "tablet",
      testIgnore: [ADMIN_SPECS, DESKTOP_ONLY_SPECS, PHONE_ONLY_SPECS],
      use: { viewport: { width: 768, height: 1024 } },
    },
    {
      name: "desktop",
      testIgnore: [ADMIN_SPECS, PHONE_ONLY_SPECS],
      use: { viewport: { width: 1024, height: 768 } },
    },
    // 管理测试会写入共享数据库，必须等依赖固定种子数据的公开浏览测试结束；站长表为单例，串行执行。
    {
      name: "admin",
      testMatch: ADMIN_SPECS,
      fullyParallel: false,
      workers: 1,
      dependencies: ["phone", "tablet", "desktop"],
      use: { viewport: { width: 1024, height: 768 } },
    },
  ],
  webServer: {
    command: process.env.CI
      ? "npm start -- --hostname 127.0.0.1 --port 3000"
      : "npm run dev -- --hostname 127.0.0.1 --port 3000",
    url: "http://127.0.0.1:3000/search",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
