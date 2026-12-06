// A8：源码里每个 un-* 属性值，在构建产物 CSS 里都必须有对应规则；缺了就失败。
// 背景：@unocss/preset-attributify 的提取器会被元素前面的 `x < y` / `x <= y` 比较运算误导而漏扫
// 该元素独有的属性值，且不报错（批 4 UpcomingHero 的 un-h="6" 即此例）。本检查用 TypeScript AST
// 读源码，与提取器无关，再到 CSS 里按 [un-NAME~="VALUE"] 逐项核对。
//
// 用法：node scripts/check-un-coverage.mjs [仓库根] [--css <已构建的 css 文件或目录>] [--json out.json] [--allow allow.json]
//   默认仓库根为本脚本所在仓库；默认用 @unocss/postcss 处理 app/globals.css（与 next build 同管线）；
//   --css 指向 .next/static/chunks 时核对真实构建产物。
// 退出码：0=全覆盖；1=有缺口。只读。零依赖 tools/，只用仓库已有的 typescript / postcss / @unocss/postcss。
import ts from "typescript";
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const opt = (n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : null;
};
const positional = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultRoot = path.resolve(scriptDir, "..");
const root = path.resolve(positional[0] ?? defaultRoot);
const cssArg = opt("--css");
const jsonOut = opt("--json");
const allowFile = opt("--allow");
const allow = new Set(allowFile ? JSON.parse(fs.readFileSync(allowFile, "utf8")) : []);

function cssUnescape(s) {
  return s.replace(/\\([0-9a-fA-F]{1,6})\s?|\\(.)/g, (_, h, c) => (h ? String.fromCodePoint(parseInt(h, 16)) : c));
}

function readCss() {
  if (cssArg) {
    const p = path.resolve(cssArg);
    const st = fs.statSync(p);
    const files = st.isDirectory()
      ? fs
          .readdirSync(p)
          .filter((f) => f.endsWith(".css"))
          .map((f) => path.join(p, f))
      : [p];
    return files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  }
  const child = `const path=require("node:path"),fs=require("node:fs");(async()=>{const postcss=require("postcss");const uno=(await import("@unocss/postcss")).default;const from=path.resolve("app/globals.css");const r=await postcss([uno({})]).process(fs.readFileSync(from,"utf8"),{from});process.stdout.write(r.css);})().catch(e=>{console.error(e);process.exit(2)});`;
  return execFileSync(process.execPath, ["-e", child], { cwd: root, maxBuffer: 256 << 20 }).toString();
}

const css = readCss();
const have = new Set();
// 兼容引擎直出的 [un-h~="6"]，以及 lightningcss 压缩后的 [un-h~=full] / [un-flex~=\~] / [un-h~=\36]。
const ATTR =
  /\[(un-[a-z0-9-]+)(~|\*|\^|\$|\|)?=(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|((?:\\[0-9a-fA-F]{1,6}\s?|\\.|[^\]\s"'\\])*))\]/g;
postcss.parse(css).walkRules((r) => {
  for (const sel of r.selectors)
    for (const m of sel.matchAll(ATTR)) have.add(`${m[1]}=${cssUnescape(m[3] ?? m[4] ?? m[5] ?? "")}`);
});

const walk = (d, o = []) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name.startsWith(".")) continue;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, o);
    else if (/\.(tsx|jsx)$/.test(e.name)) o.push(p);
  }
  return o;
};
const files = ["app", "components", "lib"]
  .filter((d) => fs.existsSync(path.join(root, d)))
  .flatMap((d) => walk(path.join(root, d)));
const used = new Map();
const dynamic = [];
for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  if (!/\bun-[a-z]/.test(src)) continue;
  const sf = ts.createSourceFile(
    f,
    src,
    ts.ScriptTarget.Latest,
    true,
    f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const rel = path.relative(root, f);
  const visit = (n) => {
    if (ts.isJsxAttribute(n)) {
      const name = n.name.getText(sf);
      if (/^un-/.test(name)) {
        const ini = n.initializer;
        let val = null;
        if (!ini) val = "";
        else if (ts.isStringLiteral(ini)) val = ini.text;
        else if (
          ts.isJsxExpression(ini) &&
          ini.expression &&
          (ts.isStringLiteral(ini.expression) || ts.isNoSubstitutionTemplateLiteral(ini.expression))
        )
          val = ini.expression.text;
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const tag = n.parent.parent.tagName?.getText(sf) ?? "?";
        if (val === null) dynamic.push(`${rel}:${line} <${tag}> ${name}={…}`);
        else
          for (const v of val.split(/\s+/).filter(Boolean)) {
            const k = `${name}=${v}`;
            if (!used.has(k)) used.set(k, []);
            used.get(k).push({ file: rel, line, tag });
          }
        if (val === "") dynamic.push(`${rel}:${line} <${tag}> ${name} 无值（React 会丢掉，R1）`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
}

const missing = [...used.entries()].filter(([k]) => !have.has(k) && !allow.has(k));
const sites = missing.reduce((a, [, v]) => a + v.length, 0);
console.log(
  `源码 un-* 唯一取值 ${used.size} 个（出现 ${[...used.values()].reduce((a, v) => a + v.length, 0)} 处）；CSS 中 [un-*] 取值 ${have.size} 个${cssArg ? "（来自 " + cssArg + "）" : "（真实 @unocss/postcss 管线）"}`,
);
if (dynamic.length) {
  console.log(`❌ 非字面量/无值的 un-* 属性 ${dynamic.length} 处：`);
  dynamic.slice(0, 20).forEach((x) => console.log("   " + x));
}
if (missing.length) {
  console.log(`❌ 缺口：${missing.length} 个取值 / ${sites} 处使用，在 CSS 里没有对应规则（元素上该样式不会生效）：`);
  for (const [k, v] of missing)
    console.log(
      `   [${k.replace("=", '~="')}"]  ←  ${v
        .slice(0, 4)
        .map((x) => `${x.file}:${x.line} <${x.tag}>`)
        .join(" , ")}${v.length > 4 ? ` …共 ${v.length} 处` : ""}`,
    );
}
if (jsonOut)
  fs.writeFileSync(
    jsonOut,
    JSON.stringify(
      { used: used.size, have: have.size, missing: missing.map(([k, v]) => ({ key: k, sites: v })), dynamic },
      null,
      1,
    ),
  );
if (missing.length || dynamic.length) process.exit(1);
console.log("✅ 每个 un-* 属性取值在 CSS 里都有对应规则");
