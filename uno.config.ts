import { colors as wind3Colors } from "@unocss/preset-wind3/colors";
import { createRequire } from "node:module";
import { defineConfig, presetWind4, presetIcons, presetAttributify, transformerVariantGroup } from "unocss";

const require = createRequire(import.meta.url);

export default defineConfig({
  content: {
    filesystem: [
      "./app/**/*.{html,js,ts,jsx,tsx,mdx}",
      "./components/**/*.{html,js,ts,jsx,tsx,mdx}",
      "./lib/**/*.{html,js,ts,jsx,tsx,mdx}",
    ],
  },
  theme: {
    breakpoint: {
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    // 与 app/globals.css 的 --font-sans / --font-mono 保持一致
    font: {
      sans: 'var(--font-geist), "Noto Sans SC", "Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif',
      mono: 'var(--font-geist-mono), "Noto Sans Mono CJK SC", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      // 勿写成 var(--font-display)：Wind4 会输出自引用循环
      display: "var(--font-sans)",
    },
    text: {
      // 正文下限 14px。说明、徽标、表头沿用 text-xs，不能再是 12px。
      xs: { fontSize: "0.875rem", lineHeight: "1.25rem" },
    },
    colors: {
      ...wind3Colors,
      // 与 app/globals.css 的 --fg* 保持单一来源。fg-3 在 surface 上约 6.3:1。
      fg: {
        DEFAULT: "var(--fg)",
        secondary: "var(--fg-2)",
        muted: "var(--fg-3)",
        subtle: "var(--fg-3)",
        faint: "rgb(255 255 255 / 0.3)", // 仅装饰性占位图标，不可用于文字
      },
    },
  },
  presets: [
    presetWind4({ preflights: { reset: false } }),
    presetAttributify({ prefix: "un-", prefixedOnly: true }),
    presetIcons({
      scale: 1.2,
      collections: {
        "material-symbols": () => require("@iconify-json/material-symbols/icons.json"),
      },
      extraProperties: {
        display: "inline-block",
        "vertical-align": "middle",
      },
    }),
  ],
  // 清扫 attributify 误报的无值属性规则；并去掉 focus-ring 与仓库组件类的撞名光环
  blocklist: [/^\[(?!un-)[^\]]*=""\]$/, "focus-ring"],
  transformers: [transformerVariantGroup()],
  rules: [["animate-fade-in", { animation: "fadeIn 0.5s ease-out forwards" }]],
  preflights: [
    {
      getCSS: () => `
        @keyframes fadeIn {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
      `,
    },
  ],
});
