"use client";

import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY, syncBrandToTheme, type ThemeId } from "@/lib/themes";

const PALETTES = [
  { id: "default", name: "极光玫瑰", colorClass: "bg-[#ff5c9d]", glowColor: "transparent" },
  { id: "lagoon", name: "深海霓虹", colorClass: "bg-[#2ee6d6]", glowColor: "rgba(46,230,214,0.6)" },
  { id: "golden", name: "金色时刻", colorClass: "bg-[#ffb627]", glowColor: "rgba(255,182,39,0.6)" },
] as const;

/** 提供零运行负担的影院氛围主题切换控件，并持久化到本地存储。 */
export default function ThemeToggle() {
  const [currentTheme, setCurrentTheme] = useState<string>("default");

  useEffect(() => {
    const handle = requestAnimationFrame(() => {
      const saved = document.documentElement.getAttribute("data-theme") || "default";
      setCurrentTheme(saved);
    });
    return () => cancelAnimationFrame(handle);
  }, []);

  const handleSelect = (themeId: ThemeId) => {
    const active = (document.documentElement.getAttribute("data-theme") as ThemeId | null) || "default";
    setCurrentTheme(themeId);
    // Re-clicking the active theme must not call syncBrandToTheme: that would wipe
    // doodle favicon overrides, and data-theme would not change to trigger reapply.
    if (themeId === active) return;

    if (themeId === "default") {
      document.documentElement.removeAttribute("data-theme");
      try {
        localStorage.removeItem(THEME_STORAGE_KEY);
      } catch {}
    } else {
      document.documentElement.setAttribute("data-theme", themeId);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, themeId);
      } catch {}
    }

    syncBrandToTheme(themeId);
  };

  return (
    <div
      role="group"
      aria-label="影院氛围主题"
      className="surface-control"
      un-flex="~"
      un-items="center"
      un-gap="1.5"
      un-p="x-2.5 y-1"
      un-text="xs"
      un-rounded="full"
    >
      <span un-text="xs fg-secondary" un-font="medium">
        氛围
      </span>
      <div un-flex="~" un-items="center" un-gap="1">
        {PALETTES.map((palette) => {
          const isActive = currentTheme === palette.id;
          return (
            <button
              key={palette.id}
              type="button"
              onClick={() => handleSelect(palette.id)}
              aria-label={`切换为${palette.name}主题`}
              aria-pressed={isActive}
              title={palette.name}
              un-flex="~"
              un-items="center"
              un-justify="center"
              un-size="6"
              un-p="0"
              un-rounded="full"
              un-transition="transform"
              un-duration="200"
              un-cursor="pointer"
              un-hover="scale-110"
              un-active="scale-95"
            >
              <span
                className={`size-3.5 rounded-full ${palette.colorClass} transition-all duration-300 ${
                  isActive
                    ? "scale-110 ring-2 ring-white/80 ring-offset-1 ring-offset-black/60 shadow-[0_0_8px_var(--un-glow)]"
                    : "opacity-60 hover:opacity-100"
                }`}
                style={
                  {
                    "--un-glow": palette.glowColor,
                  } as React.CSSProperties
                }
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
