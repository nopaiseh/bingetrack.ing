import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import eslintConfigPrettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // 公开页 CSP 含 'unsafe-inline'，全局禁止新增 dangerouslySetInnerHTML，防止引入 XSS。
    rules: {
      "react/no-danger": "error",
    },
  },
  {
    // 仅放行已审计的固定主题初始化脚本（SHA-256 CSP）与经 serializeJsonLd 转义的结构化数据页。
    // glob 中 `[...]` 是字符类，需转义以精确匹配 Next 动态路由目录名。
    files: [
      "app/layout.tsx",
      "app/page.tsx",
      "app/movies/\\[id\\]/page.tsx",
      "app/shows/\\[id\\]/page.tsx",
      "app/shows/\\[id\\]/seasons/\\[seasonId\\]/page.tsx",
      "app/albums/\\[id\\]/page.tsx",
      "app/books/\\[id\\]/page.tsx",
      "app/music/\\[id\\]/page.tsx",
      "app/people/\\[id\\]/page.tsx",
    ],
    rules: {
      "react/no-danger": "off",
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "next-env.d.ts",
  ]),
  eslintConfigPrettier,
]);

export default eslintConfig;
