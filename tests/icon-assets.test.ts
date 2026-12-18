import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import manifest from "@/app/manifest";
import { DOODLES } from "@/lib/doodles/registry";
import { DEFAULT_FAVICONS } from "@/lib/themes";

test("PWA、默认品牌和所有历史与未来 Doodle 的图标资源仍存在", () => {
  const paths = [
    ...Object.values(DEFAULT_FAVICONS),
    ...DOODLES.flatMap((doodle) => Object.values(doodle.favicons ?? {})),
    ...(manifest().icons ?? []).map((icon) => icon.src),
    "/icons/apple-touch-icon.png",
  ];
  for (const path of paths) {
    expect(existsSync(join(process.cwd(), "public", path)), path).toBe(true);
  }
  expect(existsSync(join(process.cwd(), "app/favicon.ico"))).toBe(true);
});
