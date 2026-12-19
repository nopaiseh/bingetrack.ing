import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DashboardYearPicker from "@/components/DashboardYearPicker";

function setup() {
  const onSelect = vi.fn();
  const user = userEvent.setup();
  render(
    <>
      <DashboardYearPicker years={["All Time", 2026, 2025]} selectedYear="All Time" onSelect={onSelect} />
      <button type="button">下一项</button>
    </>,
  );
  return { user, onSelect, input: screen.getByRole("combobox", { name: "筛选年份" }) };
}

describe("DashboardYearPicker 键盘无障碍", () => {
  it("Escape 收起列表且保留输入框焦点，Tab 正常移向下一项", async () => {
    const { user, input } = setup();
    await user.tab();
    expect(input).toHaveFocus();
    expect(screen.getByRole("listbox")).toBeVisible();
    await user.keyboard("{ArrowDown}{Escape}");
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(input).not.toHaveAttribute("aria-activedescendant");
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-expanded", "true");
    await user.tab();
    expect(screen.getByRole("button", { name: "下一项" })).toHaveFocus();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("无匹配年份时不引用不存在的选项", async () => {
    const { user, input, onSelect } = setup();
    await user.click(input);
    await user.type(input, "1900");
    expect(screen.getByText("无结果")).toBeInTheDocument();
    expect(input).not.toHaveAttribute("aria-activedescendant");
    await user.keyboard("{ArrowUp}{ArrowDown}{Enter}");
    expect(input).not.toHaveAttribute("aria-activedescendant");
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("键盘和鼠标仍可选择年份，列表选项不进入 Tab 序列", async () => {
    const { user, input, onSelect } = setup();
    await user.click(input);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    const active = screen.getByRole("option", { name: "2026" });
    expect(active).toHaveAttribute("tabindex", "-1");
    expect(input).toHaveAttribute("aria-activedescendant", active.id);
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("2026");
    expect(input).toHaveFocus();
    await user.click(input);
    await user.click(screen.getByRole("option", { name: "2025" }));
    expect(onSelect).toHaveBeenCalledWith("2025");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
