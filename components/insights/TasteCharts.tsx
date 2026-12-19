import { ratingTierLabel } from "@/components/MediaRatingBadge";
import { MIN_PREFERENCE_SAMPLES, type Preference, type TasteProfile } from "@/lib/functions/taste-profile";

function metric(value: number | null, suffix = "") {
  return value == null ? "—" : `${value.toFixed(1)}${suffix}`;
}

function PreferenceChart({ title, items }: { title: string; items: Preference[] }) {
  return (
    <section className="surface-card taste-panel" aria-label={title}>
      <h2 un-text="lg fg" un-font="semibold">
        {title}
      </h2>
      {items.length ? (
        <ul className="taste-list">
          {items.map((item) => (
            <li key={item.name}>
              <div className="taste-preference-label">
                <span>{item.name}</span>
                <span un-font="mono" un-text="fg-secondary sm">
                  {item.average.toFixed(1)} 分 · {item.count} 项
                </span>
              </div>
              <div className="taste-track" aria-hidden="true">
                <span style={{ width: `${item.average * 10}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p un-text="sm fg-muted" un-m="t-4">
          暂无符合样本门槛的标签
        </p>
      )}
    </section>
  );
}

export default function TasteCharts({ profile, allTime }: { profile: TasteProfile; allTime: boolean }) {
  if (!profile.count)
    return (
      <p className="surface-card taste-panel" un-text="fg-secondary" role="status">
        暂无已完成且有评分的作品。
      </p>
    );

  const metrics = [
    { label: "有评分作品", value: String(profile.count) },
    { label: "平均评分", value: metric(profile.average) },
    { label: "评分中位数", value: metric(profile.median) },
    { label: "高分率（≥ 8）", value: metric(profile.highPercent, "%") },
    { label: "低分率（< 5）", value: metric(profile.lowPercent, "%") },
  ];
  const maxTier = Math.max(1, ...profile.tiers);
  const maxDecade = Math.max(1, ...profile.decades.map((item) => item.count));

  return (
    <div un-space="y-6">
      <dl className="taste-metrics">
        {metrics.map((item) => (
          <div className="surface-card taste-metric" key={item.label}>
            <dt un-text="sm fg-secondary">{item.label}</dt>
            <dd un-font="mono" un-text="2xl fg" un-m="t-2">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      <section className="surface-card taste-panel" aria-label="十级评分分布">
        <h2 un-text="lg fg" un-font="semibold">
          十级评分分布
        </h2>
        <p un-text="sm fg-secondary" un-m="t-1">
          每项作品计一次，0 分属于有效评分。
        </p>
        <ol className="taste-histogram">
          {[...profile.tiers].reverse().map((count, index) => {
            const tier = 9 - index;
            return (
              <li key={tier} className="taste-histogram-item">
                <span un-text="sm fg-secondary">{ratingTierLabel(tier)}</span>
                <div className="taste-track" aria-hidden="true">
                  <span style={{ width: `${(count / maxTier) * 100}%` }} />
                </div>
                <span un-text="sm fg" un-font="mono">
                  {count}
                </span>
              </li>
            );
          })}
        </ol>
      </section>

      <div>
        <h2 un-text="xl fg" un-font="semibold">
          偏好分析
        </h2>
        <p un-text="sm fg-secondary" un-m="t-1 b-4">
          每个标签至少 {MIN_PREFERENCE_SAMPLES} 项有评分作品，按平均分取前五；多标签作品可参与多个标签。
        </p>
        <div className="taste-preferences">
          <PreferenceChart title="类型偏好" items={profile.genres} />
          <PreferenceChart title="地区偏好" items={profile.regions} />
          <PreferenceChart title="语言偏好" items={profile.languages} />
        </div>
      </div>

      {allTime && profile.decades.length > 0 && (
        <section className="surface-card taste-panel" aria-label="发行年代分析">
          <h2 un-text="lg fg" un-font="semibold">
            发行年代分析
          </h2>
          <p un-text="sm fg-secondary" un-m="t-1">
            按作品首个发行年份归类；条长为作品数量，另列平均评分。
          </p>
          <ul className="taste-list">
            {profile.decades.map((item) => (
              <li key={item.name}>
                <div className="taste-preference-label">
                  <span>{item.name} 年代</span>
                  <span un-font="mono" un-text="sm fg-secondary">
                    {item.count} 项 · {item.average.toFixed(1)} 分
                  </span>
                </div>
                <div className="taste-track" aria-hidden="true">
                  <span style={{ width: `${(item.count / maxDecade) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
