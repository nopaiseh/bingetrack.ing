import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Brand from "@/components/Brand";
import DoodleProvider from "@/components/doodles/DoodleProvider";
import { FIXTURE_DOODLES } from "@/tests/helpers/doodle-fixtures";
import { applyDoodleAccent, applyDoodlePalette } from "@/lib/doodles/brand-effects";
import { DOODLES } from "@/lib/doodles/registry";

let session: Map<string, string>;

beforeEach(() => {
  session = new Map();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => session.get(key) ?? null,
    setItem: (key: string, value: string) => session.set(key, value),
    removeItem: (key: string) => session.delete(key),
    clear: () => session.clear(),
  });
  window.history.replaceState({}, "", "/");
  document.documentElement.style.cssText = "";
  document.documentElement.removeAttribute("data-doodle-boot");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DoodleProvider preview wiring", () => {
  it("adopts the parser-time theme without clearing or reapplying the color tokens", async () => {
    const root = document.documentElement;
    const christmas = DOODLES.find((doodle) => doodle.id === "christmas")!;
    applyDoodleAccent(christmas.accent);
    applyDoodlePalette(christmas.palette);
    root.setAttribute("data-doodle-boot", "christmas");
    window.history.replaceState({}, "", "/?doodle=off");
    const setProperty = vi.spyOn(root.style, "setProperty");
    try {
      render(
        <DoodleProvider>
          <Brand variant="public" />
        </DoodleProvider>,
      );
      await act(async () => {
        await new Promise((resolve) => window.setTimeout(resolve, 20));
      });
      expect(root.style.getPropertyValue("--canvas")).toBe("#091410");
      expect(root.style.getPropertyValue("--accent")).toBe("#FF5A6E");
      expect(root).toHaveAttribute("data-doodle-decoration", "christmas");
      expect(root).not.toHaveAttribute("data-doodle-boot");
      expect(session.has("bingetrack-doodle-preview")).toBe(false);
      expect(setProperty).not.toHaveBeenCalled();
    } finally {
      setProperty.mockRestore();
    }
  });

  it("adopts an explicit off boot decision instead of resolving the preview again", async () => {
    const root = document.documentElement;
    root.setAttribute("data-doodle-boot", "off");
    window.history.replaceState({}, "", "/?doodle=christmas");
    render(
      <DoodleProvider>
        <Brand variant="public" />
      </DoodleProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 20));
    });
    expect(root).not.toHaveAttribute("data-doodle-boot");
    expect(root).not.toHaveAttribute("data-doodle-decoration");
    expect(root.style.getPropertyValue("--canvas")).toBe("");
    expect(session.has("bingetrack-doodle-preview")).toBe(false);
  });

  it("applies the Christmas palette and restores default tokens when unmounted", async () => {
    window.history.replaceState({}, "", "/?doodle=christmas");
    localStorage.setItem("bingetrack-theme", "lagoon");
    const { unmount } = render(
      <DoodleProvider>
        <Brand variant="public" />
      </DoodleProvider>,
    );
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 20));
    });
    expect(document.documentElement.style.getPropertyValue("--canvas")).toBe("#091410");
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("#FF5A6E");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(document.documentElement).toHaveAttribute("data-doodle-decoration", "christmas");
    unmount();
    expect(document.documentElement.style.getPropertyValue("--canvas")).toBe("");
    expect(document.documentElement.style.getPropertyValue("--accent")).toBe("");
    expect(document.documentElement).not.toHaveAttribute("data-doodle-decoration");
    localStorage.removeItem("bingetrack-theme");
  });

  it("forces a fixture doodle via ?doodle=<id> and persists to sessionStorage", async () => {
    window.history.replaceState({}, "", "/?doodle=fixture-preview-only");
    render(
      <DoodleProvider doodles={FIXTURE_DOODLES}>
        <Brand variant="public" homeHref="/" subtitle="link" />
      </DoodleProvider>,
    );

    const subtitle = await screen.findByRole("link", { name: "Fixture doodle subtitle" });
    expect(subtitle).toHaveAttribute("href", "/doodles/fixture-preview-only");
    expect(session.get("bingetrack-doodle-preview")).toBe("fixture-preview-only");
  });

  it("forces the original brand with ?doodle=off even inside a date window", async () => {
    vi.useFakeTimers({ now: new Date("2026-03-20T12:00:00+08:00") });
    window.history.replaceState({}, "", "/?doodle=off");
    render(
      <DoodleProvider doodles={FIXTURE_DOODLES}>
        <div data-testid="brand">
          <Brand variant="public" homeHref="/" subtitle="link" />
        </div>
      </DoodleProvider>,
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.queryByRole("link", { name: "Fixture doodle subtitle" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
    expect(screen.getByTestId("brand")).toHaveTextContent("bingetrack.ing");
    expect(session.get("bingetrack-doodle-preview")).toBe("off");
    expect(document.documentElement).not.toHaveAttribute("data-doodle-decoration");
  });

  it("does not render a subtitle link when the href cannot be used", async () => {
    window.history.replaceState({}, "", "/?doodle=fixture-unsafe-subtitle");
    render(
      <DoodleProvider
        doodles={[
          {
            id: "fixture-unsafe-subtitle",
            start: "2099-01-01T00:00:00+08:00",
            end: "2099-01-02T00:00:00+08:00",
            subtitleLink: {
              href: "//evil.example",
              label: "Unsafe subtitle",
              Link: ({ href, className }: { href: string; className?: string }) => (
                <a href={href} className={className}>
                  Unsafe subtitle
                </a>
              ),
            },
          },
        ]}
      >
        <Brand variant="public" homeHref="/" subtitle="link" />
      </DoodleProvider>,
    );

    await act(async () => {
      await new Promise((resolve) => {
        window.setTimeout(resolve, 20);
      });
    });

    expect(screen.queryByRole("link", { name: "Unsafe subtitle" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
  });

  it("does not persist an unknown ?doodle= id over an active date-window doodle", async () => {
    vi.useFakeTimers({ now: new Date("2026-03-20T12:00:00+08:00") });
    window.history.replaceState({}, "", "/?doodle=totally-unknown");
    render(
      <DoodleProvider doodles={FIXTURE_DOODLES}>
        <div data-testid="brand">
          <Brand variant="public" />
        </div>
      </DoodleProvider>,
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(session.has("bingetrack-doodle-preview")).toBe(false);
    // Unknown preview ignored → date window still activates fixture-sgt-window (no custom Mark).
    expect(screen.getByTestId("brand")).toHaveTextContent("bingetrack.ing");
  });
});
