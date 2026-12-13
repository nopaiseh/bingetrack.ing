import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Brand from "@/components/Brand";
import DoodleBanner from "@/components/doodles/DoodleBanner";
import DoodleProvider from "@/components/doodles/DoodleProvider";
import { FIXTURE_DOODLES } from "@/tests/helpers/doodle-fixtures";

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
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.cssText = "";
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DoodleProvider preview wiring", () => {
  it("forces a fixture doodle via ?doodle=<id> and persists to sessionStorage", async () => {
    window.history.replaceState({}, "", "/?doodle=fixture-preview-only");
    render(
      <DoodleProvider doodles={FIXTURE_DOODLES}>
        <DoodleBanner />
        <Brand variant="public" />
      </DoodleProvider>,
    );

    const banner = await screen.findByRole("region", { name: "站点主题提示" });
    expect(within(banner).getByRole("link", { name: "Fixture doodle banner" })).toHaveAttribute(
      "href",
      "/doodles/fixture-preview-only",
    );
    expect(within(banner).queryByRole("button", { name: "关闭提示" })).not.toBeInTheDocument();
    expect(session.get("bingetrack-doodle-preview")).toBe("fixture-preview-only");
  });

  it("forces the original brand with ?doodle=off even inside a date window", async () => {
    vi.useFakeTimers({ now: new Date("2026-03-20T12:00:00+08:00") });
    window.history.replaceState({}, "", "/?doodle=off");
    render(
      <DoodleProvider doodles={FIXTURE_DOODLES}>
        <DoodleBanner />
        <div data-testid="brand">
          <Brand variant="public" />
        </div>
      </DoodleProvider>,
    );

    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
    expect(screen.getByTestId("brand")).toHaveTextContent("bingetrack.ing");
    expect(session.get("bingetrack-doodle-preview")).toBe("off");
  });

  it("does not reserve banner offset when the notice href cannot be rendered", async () => {
    window.history.replaceState({}, "", "/?doodle=fixture-unsafe-banner");
    render(
      <DoodleProvider
        doodles={[
          {
            id: "fixture-unsafe-banner",
            start: "2099-01-01T00:00:00+08:00",
            end: "2099-01-02T00:00:00+08:00",
            banner: {
              text: "Unsafe banner",
              href: "//evil.example",
            },
          },
        ]}
      >
        <DoodleBanner />
      </DoodleProvider>,
    );

    await act(async () => {
      await new Promise((resolve) => {
        window.setTimeout(resolve, 20);
      });
    });

    expect(screen.queryByRole("region", { name: "站点主题提示" })).not.toBeInTheDocument();
    expect(document.documentElement.style.getPropertyValue("--doodle-banner-offset")).toBe("");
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
