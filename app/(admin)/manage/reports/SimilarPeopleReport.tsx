import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { reports } from "@/lib/admin/reports";
import { fetchAllPages } from "@/lib/supabase/fetch-all-pages";
import StatusModal from "../StatusModal";
import SimilarPeopleGroup, { type SimilarPerson } from "./SimilarPeopleGroup";
import PageHeader from "../../PageHeader";

/** 一次最多处理的人物数；疑似重复通常只有几组，超出时提示先处理前面的。 */
const LIMIT = 300;

/** 疑似重复人物按写法分组显示，每组可合并或标记为不是同一人。 */
export default async function SimilarPeopleReport({
  db,
  merged,
  dismissed,
  nonce,
}: {
  db: SupabaseClient;
  merged?: string;
  dismissed?: string;
  nonce?: string;
}) {
  const config = reports["similar-people"];
  const { data, count, error } = await db
    .from(config.view)
    .select("link_id,title,detail,group_key", { count: "exact" })
    .order("sort_key")
    .order("id")
    .limit(LIMIT);
  if (error) throw new Error("无法读取报告，请确认数据库迁移已应用后重试。");
  const rows = (data ?? []) as { link_id: string; title: string; detail: string; group_key: string }[];
  const ids = rows.map((row) => row.link_id);
  const credits = ids.length
    ? await fetchAllPages<{ person_id: string; media_item_id: string }>((from, to) =>
        db
          .from("media_credits")
          .select("person_id,media_item_id")
          .in("person_id", ids)
          .order("person_id")
          .order("media_item_id")
          .order("role")
          .range(from, to),
      )
    : { data: [] as { person_id: string; media_item_id: string }[], error: null };
  if (credits.error) throw new Error("无法读取人物的作品数量，请重试。");
  const works = new Map<string, Set<string>>();
  for (const credit of credits.data ?? [])
    works.set(credit.person_id, (works.get(credit.person_id) ?? new Set()).add(credit.media_item_id));
  const groups = new Map<string, SimilarPerson[]>();
  for (const row of rows)
    groups.set(row.group_key, [
      ...(groups.get(row.group_key) ?? []),
      {
        id: row.link_id,
        name: row.title,
        alias: row.detail === "未填别名" ? null : row.detail,
        works: works.get(row.link_id)?.size ?? 0,
      },
    ]);

  return (
    <section>
      <PageHeader
        eyebrow={
          <Link href="/manage/reports" un-hover="text-fg">
            ← 全部报告
          </Link>
        }
        title={config.label}
        description={`共 ${groups.size} 组、${count ?? 0} ${config.unit} · 合并后删除重复的人物；不是同一人的标记后不再出现。`}
      />
      {merged && <StatusModal key={nonce} message={`已合并并删除 ${Number(merged) || 0} 位人物。`} />}
      {dismissed && <StatusModal key={nonce} message="已标记为不是同一人，这组不会再出现。" />}
      {groups.size > 0 ? (
        <div un-space="y-5">
          {[...groups].map(([key, people]) => (
            <SimilarPeopleGroup key={key} people={people} />
          ))}
        </div>
      ) : (
        <div className="surface-panel" un-p="x-6 y-16" un-text="center" un-rounded="2xl">
          <span
            className="i-material-symbols-check-circle-outline-rounded"
            un-block="~"
            un-size="8"
            un-m="x-auto b-3"
            un-text="[var(--accent)]"
            aria-hidden="true"
          />
          <p un-text="fg-muted">没有疑似重复的人物。</p>
        </div>
      )}
      {(count ?? 0) > LIMIT && (
        <p un-m="t-6" un-text="sm fg-muted">
          只显示前 {LIMIT} 位人物，处理后刷新即可看到其余的。
        </p>
      )}
    </section>
  );
}
