import Link from "next/link";
import { publicPathForDbType } from "@/lib/media-types";
import type { Connections } from "@/lib/functions/taste-connections";
import type { WrappedSnapshot } from "@/lib/functions/wrapped-profile";
import type { TasteType } from "@/lib/functions/taste-profile";

const MEDIA_UNITS: Record<TasteType, string> = { movie: "部", tv_show: "部", album: "张", music: "首", book: "本" };

export type WrappedPeople = { type: TasteType; label: string; data: Connections | null }[];

function Rankings({ snapshot, heading }: { snapshot: WrappedSnapshot; heading: string }) {
  const groups = snapshot.types.filter((group) => group.picks.length);
  return (
    <section className="surface-panel taste-panel" aria-label={heading}>
      <h2 className="wrapped-heading">{heading}</h2>
      <p un-text="sm fg-secondary" un-m="t-2">
        每类媒体按已完成且有评分的作品取前 5 名。
      </p>
      {groups.length ? (
        <div className="wrapped-grid" un-m="t-4">
          {groups.map((group) => (
            <section className="surface-card taste-metric" key={group.type}>
              <h3 un-text="lg fg" un-font="semibold">
                {group.label}
              </h3>
              <ol className="taste-list">
                {group.picks.map((pick) => {
                  const href = publicPathForDbType(group.type, pick.id);
                  return (
                    <li className="wrapped-ranking" key={pick.id}>
                      <div className="wrapped-ranking-title">
                        {href ? (
                          <Link prefetch={false} href={href} className="focus-ring wrapped-work-link">
                            {pick.title}
                          </Link>
                        ) : (
                          <span>{pick.title}</span>
                        )}
                        {pick.year && <span un-text="xs fg-secondary">{pick.year}</span>}
                      </div>
                      <span className="wrapped-score">{pick.score.toFixed(1)}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      ) : (
        <p un-text="sm fg-secondary" un-m="t-3">
          暂无已完成且有评分的作品。
        </p>
      )}
    </section>
  );
}

export default function WrappedReport({
  snapshot,
  allTime,
  year,
  people,
}: {
  snapshot: WrappedSnapshot;
  allTime: WrappedSnapshot;
  year: string | null;
  people: WrappedPeople;
}) {
  const groups = snapshot.types.filter((group) => group.total);
  const preferences = snapshot.types.filter((group) => group.preference.length);
  return (
    <>
      <section className="surface-panel taste-panel wrapped-hero" aria-label="收藏概况">
        <div>
          <p className="wrapped-scope">{year ? `${year} 年发行作品` : "全时段媒体档案"}</p>
          <p className="wrapped-big-number">{snapshot.total}</p>
          <p un-text="lg fg-secondary">收录条目</p>
        </div>
        <dl className="wrapped-metrics">
          <div>
            <dt>已完成</dt>
            <dd>{snapshot.completed}</dd>
          </div>
          <div>
            <dt>已完成且有评分</dt>
            <dd>{snapshot.rated}</dd>
          </div>
          <div>
            <dt>平均评分</dt>
            <dd>{snapshot.average?.toFixed(1) ?? "—"}</dd>
          </div>
        </dl>
        {groups.length > 0 && (
          <ul className="taste-list wrapped-breakdown">
            {groups.map((group) => (
              <li key={group.type}>
                <div className="taste-preference-label">
                  <span>{group.label}</span>
                  <span un-text="sm fg-secondary">
                    {group.total} {MEDIA_UNITS[group.type]} · 已完成 {group.completed}
                  </span>
                </div>
                <div className="taste-track" aria-hidden="true">
                  <span style={{ width: `${(group.total / snapshot.total) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Rankings snapshot={snapshot} heading={year ? `${year} 年发行作品精选` : "历史最佳榜单"} />
      {year && <Rankings snapshot={allTime} heading="历史最佳榜单" />}
      <section className="surface-panel taste-panel" aria-label="媒体品味画像">
        <h2 className="wrapped-heading">媒体品味画像</h2>
        <p un-text="sm fg-secondary" un-m="t-2">
          每类媒体按平均分展示偏好第一名，每项至少 3 个已完成且有评分的条目。
        </p>
        {preferences.length ? (
          <div className="wrapped-grid" un-m="t-4">
            {preferences.map((group) => (
              <section key={group.type} className="surface-card taste-metric">
                <h3 un-text="lg fg" un-font="semibold">
                  {group.label}
                </h3>
                <ul className="taste-list">
                  {group.preference.map((item) => (
                    <li key={item.label}>
                      <p un-text="xs fg-secondary">{item.label}</p>
                      <div className="taste-preference-label">
                        <span un-font="semibold">{item.name}</span>
                        <span un-text="sm fg-secondary">
                          {item.average.toFixed(1)} 分 · {item.count} {MEDIA_UNITS[group.type]}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p un-text="sm fg-secondary" un-m="t-3">
            暂无符合样本要求的偏好。
          </p>
        )}
      </section>
      <section className="surface-panel taste-panel" aria-label="全时段人物偏好">
        <h2 className="wrapped-heading">全时段人物偏好</h2>
        <p un-text="sm fg-secondary" un-m="t-2">
          各角色平均分最高的人物，至少 3 个已完成且有评分的条目；不受发行年份筛选影响。
        </p>
        {people.some((group) => group.data === null) && (
          <p role="status" un-text="sm fg-secondary" un-m="t-3">
            部分人物数据暂不可用，未展示的类别不代表暂无偏好。
          </p>
        )}
        {people.some((group) => group.data?.people.some((role) => role.entries.length)) ? (
          <div className="wrapped-grid" un-m="t-4">
            {people.map(({ type, label, data }) => {
              const roles = data?.people.filter((role) => role.entries.length) ?? [];
              return roles.length ? (
                <section className="surface-card taste-metric" key={type}>
                  <h3 un-text="lg fg" un-font="semibold">
                    {label}
                  </h3>
                  <ul className="taste-list">
                    {roles.map((role) => {
                      const entry = role.entries[0];
                      return (
                        <li key={role.code}>
                          <p un-text="xs fg-secondary">{role.label}</p>
                          <div className="taste-preference-label">
                            <span un-font="semibold">
                              {entry.name}
                              {entry.alternateName ? `（${entry.alternateName}）` : ""}
                            </span>
                            <span un-text="sm fg-secondary">
                              {entry.average.toFixed(1)} 分 · {entry.count} {MEDIA_UNITS[type]}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ) : null;
            })}
          </div>
        ) : (
          people.every((group) => group.data !== null) && (
            <p un-text="sm fg-secondary" un-m="t-3">
              暂无符合样本要求的人物。
            </p>
          )
        )}
      </section>
      <section className="surface-panel taste-panel" aria-label="全时段收藏成就">
        <h2 className="wrapped-heading">全时段收藏成就</h2>
        <dl className="wrapped-metrics wrapped-achievements" un-m="t-4">
          <div>
            <dt>收录条目</dt>
            <dd>{allTime.total}</dd>
          </div>
          <div>
            <dt>已完成</dt>
            <dd>{allTime.completed}</dd>
          </div>
          <div>
            <dt>9 分及以上作品</dt>
            <dd>{allTime.masterpieces}</dd>
          </div>
          <div>
            <dt>覆盖发行年份数</dt>
            <dd>{allTime.knownYears}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}
