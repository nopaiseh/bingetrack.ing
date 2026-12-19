import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import SearchTag from "@/components/SearchTag";

test.each([
  ["科幻", "genre", "/search?genre=%E7%A7%91%E5%B9%BB"],
  ["王家卫", "director", "/search?q=%E7%8E%8B%E5%AE%B6%E5%8D%AB&creditRole=director"],
  ["复仇者联盟", "series", "/search?seriesName=%E5%A4%8D%E4%BB%87%E8%80%85%E8%81%94%E7%9B%9F"],
  ["漫威电影宇宙", "series", "/search?seriesName=%E6%BC%AB%E5%A8%81%E7%94%B5%E5%BD%B1%E5%AE%87%E5%AE%99"],
] as const)(
  "builds the correct search link for %s",
  /* 验证不同搜索标签渲染出对应分类和编码后的搜索地址。 */ (label, category, href) => {
    render(<SearchTag label={label} category={category} />);
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", href);
  },
);
