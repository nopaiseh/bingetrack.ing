import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": import.meta.dirname,
      "server-only": `${import.meta.dirname}/node_modules/next/dist/compiled/server-only/empty.js`,
    },
  },
  test: {
    globals: true,
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: "node",
          environment: "node",
          include: ["tests/**/*.test.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "dom",
          environment: "jsdom",
          pool: "vmThreads",
          setupFiles: ["./tests/setup.ts"],
          include: ["tests/**/*.test.tsx"],
          exclude: ["tests/auth-confirm-page.test.tsx"],
        },
      },
      {
        // auth-confirm-page.test.tsx 需要重定义 window.location，在 vmThreads 中该属性不可配置，单独走默认 forks 池。
        extends: true,
        test: {
          name: "dom-forks",
          environment: "jsdom",
          setupFiles: ["./tests/setup.ts"],
          include: ["tests/auth-confirm-page.test.tsx"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: [
        "lib/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "app/api/**/*.ts",
        "app/**/route.ts",
        "app/**/*actions.ts",
        "**/proxy.ts",
      ],
      exclude: [
        "lib/types/**",
        "**/*.d.ts",
        "tests/**",
        "e2e/**",
        "**/*.{test,spec}.{ts,tsx}",
        "**/*.config.{js,mjs,cjs,ts,mts,cts}",
        "**/generated/**",
        ".next/**",
        "coverage/**",
      ],
      // 比当前覆盖率低约 3 个百分点：现有测试可以通过，明显回退会失败。
      thresholds: {
        lines: 87,
        statements: 84,
        functions: 83,
        branches: 77,
      },
    },
  },
});
