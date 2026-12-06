import Image from "next/image";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import LetterTile from "@/components/LetterTile";
import {
  readAiringShows,
  readLibraryCounts,
  readReportCounts,
  RECENT_DAYS,
  type AiringShow,
} from "@/lib/admin/overview";
import { reports } from "@/lib/admin/reports";
import AddMediaMenu from "./AddMediaMenu";
import GlobalSearch from "./GlobalSearch";
import { formatCount } from "./media/series/shared";
import PageHeader, { AdminCrumb } from "../PageHeader";

const REPORT_PREVIEW = 4;

/** 无法推算日期时，按原因说明，不笼统说缺少日期。 */
const noDateText = {
  same_day: "最近几集同一天上线，没有播出间隔可推算",
  missing: "最近几集没有播出日期，无法推算下一集",
  irregular: "播出日期倒序或间隔超过一年，不推算下一集",
} as const;

/** 待录入的说明：推算日期已到的提示尚未录入，否则提示下一集何时播出。 */
function dueText(show: AiringShow) {
  if (!show.lastEpisode) return { text: `第 ${show.season} 季还没有单集`, overdue: true };
  const { releaseDate, dateBasis } = show.next;
  if (!releaseDate)
    return {
      text: noDateText[dateBasis === "same_day" || dateBasis === "irregular" ? dateBasis : "missing"],
      overdue: false,
    };
  const how = dateBasis === "single" ? "按每周推算" : "按间隔推算";
  const date = releaseDate.slice(5);
  return show.overdue
    ? { text: `${how} ${date} 已播出，尚未录入`, overdue: true }
    : { text: `${how} ${date} 播出下一集`, overdue: false };
}

/** 管理首页：全局搜索、待录入的节目与待处理的报告，登录后先看到需要做的事。 */
export default async function Overview({ db }: { db: SupabaseClient }) {
  const today = new Date().toISOString().slice(0, 10);
  const [counts, airing, reportCounts] = await Promise.all([
    readLibraryCounts(db),
    readAiringShows(db, today),
    readReportCounts(db),
  ]);
  const pending = [...reportCounts]
    .flatMap(([kind, count]) => (count ? [{ kind, count }] : []))
    .sort((a, b) => b.count - a.count);

  return (
    <section un-space="y-6">
      <PageHeader
        eyebrow={<AdminCrumb current="概览" />}
        title="管理概览"
        description={
          <>
            电影 {formatCount(counts.movie)} · 电视节目 {formatCount(counts.tv_show)} · 单集{" "}
            {formatCount(counts.tv_episode)} · 人物 {formatCount(counts.people)}
          </>
        }
        descriptionClassName="font-mono"
        actions={<AddMediaMenu />}
      />

      <GlobalSearch />

      {/* 单列也要写明 grid-cols-1：隐式列按内容最小宽度撑开，不换行的标题会把卡片顶出手机屏幕。 */}
      <div un-grid="~ cols-1" un-gap="6" un-xl="grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] items-start">
        <section aria-labelledby="airing-title" className="surface-panel" un-p="5 b-3" un-rounded="2xl">
          <div un-flex="~" un-items="baseline" un-justify="between" un-gap="3" un-m="b-1">
            <h2 id="airing-title" className="admin-section-title" un-text="base white" un-font="medium">
              待录入
            </h2>
            <span un-text="xs fg-muted">最近 {RECENT_DAYS} 天有播出的节目</span>
          </div>
          {airing.length ? (
            <ul>
              {airing.map((show) => {
                const due = dueText(show);
                const addSeason = show.season == null;
                return (
                  <li
                    key={show.id}
                    un-flex="~"
                    un-items="center"
                    un-gap="3.5"
                    un-p="x-1 y-3"
                    un-border="t white/[0.07]"
                    un-sm="px-2"
                    un-first="border-t-0"
                  >
                    {show.coverUrl ? (
                      <Image
                        src={show.coverUrl}
                        alt=""
                        width={36}
                        height={54}
                        un-shrink="0"
                        un-object="cover"
                        un-w="9"
                        un-h="[54px]"
                        un-rounded="md"
                      />
                    ) : (
                      <span
                        un-relative="~"
                        un-shrink="0"
                        un-overflow="hidden"
                        un-w="9"
                        un-h="[54px]"
                        un-border="~ white/10"
                        un-rounded="md"
                      >
                        <LetterTile title={show.title} decorative />
                      </span>
                    )}
                    <div un-flex="1" un-min="w-0">
                      <Link
                        href={`/manage/media/${show.id}?type=tv_show`}
                        un-block="~"
                        un-text="white"
                        un-font="medium"
                        un-truncate="~"
                        un-hover="text-[var(--accent-hover)]"
                      >
                        {show.title}
                      </Link>
                      <p un-m="t-0.5" un-text="xs fg-muted" un-font="mono">
                        最近播出 {show.lastAired}
                        {show.lastEpisode && show.season != null
                          ? ` · 已录入到 S${show.season}E${show.lastEpisode.number}`
                          : ""}
                      </p>
                      <p
                        className={`mt-0.5 font-mono text-xs ${due.overdue ? "text-[var(--accent-light)]" : "text-fg-muted"}`}
                      >
                        {due.text}
                      </p>
                    </div>
                    <Link
                      href={`/manage/media/${show.id}?type=tv_show&add=${addSeason ? "season" : "episode"}`}
                      aria-label={`为${show.title}新增第 ${addSeason ? 1 : show.next.number} ${addSeason ? "季" : "集"}`}
                      className="admin-button admin-add"
                      un-shrink="0"
                      un-whitespace="nowrap"
                    >
                      <span className="i-material-symbols-add-rounded" un-size="4.5" aria-hidden="true" />第{" "}
                      {formatCount(addSeason ? 1 : show.next.number)} {addSeason ? "季" : "集"}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p un-p="y-6" un-text="sm fg-muted">
              最近 {RECENT_DAYS} 天没有播出的节目。
            </p>
          )}
        </section>

        <section aria-labelledby="reports-title" className="surface-panel" un-p="5" un-space="y-2.5" un-rounded="2xl">
          <div un-flex="~" un-items="baseline" un-justify="between" un-gap="3">
            <h2 id="reports-title" className="admin-section-title" un-text="base white" un-font="medium">
              数据报告
            </h2>
            <span className={`font-mono text-xs ${pending.length ? "text-[var(--accent-light)]" : "text-fg-muted"}`}>
              {pending.length ? `${pending.length} 份待处理` : "全部已清理"}
            </span>
          </div>
          {pending.slice(0, REPORT_PREVIEW).map(({ kind, count }) => (
            <Link
              key={kind}
              href={`/manage/reports/${kind}`}
              un-flex="~"
              un-items="center"
              un-justify="between"
              un-gap="3"
              un-p="x-3.5 y-3"
              un-text="sm"
              un-bg="white/[0.03]"
              un-border="~ white/[0.08]"
              un-rounded="xl"
              un-transition="colors"
              un-hover="bg-white/[0.06]"
            >
              <span un-text="neutral-100">{reports[kind].label}</span>
              <span className="text-[13px]" un-text="[var(--accent-light)]" un-font="mono" un-whitespace="nowrap">
                {formatCount(count)} {reports[kind].unit}
              </span>
            </Link>
          ))}
          {!pending.length && (
            <p un-p="y-3" un-text="sm fg-muted">
              没有需要处理的资料。
            </p>
          )}
          <Link
            href="/manage/reports"
            un-inline-block="~"
            un-p="x-0.5 t-1"
            un-text="sm fg-secondary"
            un-hover="text-white"
          >
            查看全部报告 →
          </Link>
        </section>
      </div>
    </section>
  );
}
