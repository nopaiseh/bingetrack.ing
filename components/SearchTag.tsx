import Link from "next/link";

type SearchTagCategory = "genre" | "region" | "language" | "director" | "cast" | "series";

/** 将导演、演员编码为 creditRole 关键词搜索；系列用 type=series；其他分类用对应筛选参数。 */
function getSearchHref(label: string, category: SearchTagCategory) {
  if (category === "director" || category === "cast") {
    const creditRole = category === "director" ? "director" : "actor";
    return `/search?${new URLSearchParams({ q: label, creditRole }).toString()}`;
  }
  if (category === "series") {
    return `/search?${new URLSearchParams({ q: label, type: "series" }).toString()}`;
  }

  return `/search?${category}=${encodeURIComponent(label)}`;
}

/** 将标签文本渲染为链接，点击后进入对应分类的搜索结果。 */
export default function SearchTag({
  label,
  category,
  note,
}: {
  label: string;
  category: SearchTagCategory;
  /** 附在名称后的次要说明（如饰演角色），不参与搜索。 */
  note?: string;
}) {
  return (
    <Link
      href={getSearchHref(label, category)}
      un-inline-flex="~"
      un-min="h-10"
      un-items="center"
      un-rounded="full"
      un-border="~ [var(--border)]"
      un-bg="[var(--surface-2)]"
      un-p="x-3.5 y-1.5"
      un-text="sm fg-secondary"
      un-font="medium"
      un-transition="colors"
      un-hover="border-[var(--border-strong)] bg-[var(--surface-3)] text-fg"
    >
      {label}
      {note && (
        <>
          {" "}
          <span un-ml="1.5" un-font="normal" un-text="fg-subtle">
            {note}
          </span>
        </>
      )}
    </Link>
  );
}
