"use client";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { saveMedia, type ActionResult } from "../../actions";
import { mayLeaveEditor } from "@/lib/admin/navigation";
import type { SeriesStructure } from "@/lib/admin/series-structure";
import { formatCount, type QuickAddKind } from "./shared";
import { ActionNotice } from "../../StatusModal";

/** 预填日期的来源说明，推算不出时说明原因。 */
const dateHints = {
  interval: "日期按最近的播出间隔推算，可直接修改。",
  single: "只有一集有播出日期，按每周推算，可直接修改。",
  same_day: "最近几集同一天上线，没有间隔可推算，请手动填写日期。",
  missing: "最近几集没有播出日期，请手动填写。",
  irregular: "播出日期倒序或间隔超过一年，未预填日期。",
} as const;

/** 就地新增单集或季：编号、日期与时长按已有资料预填；连续录入时保存后留在弹窗，侧栏随即刷新。 */
export default function QuickAddDialog({
  kind,
  structure,
  onClose,
}: {
  kind: QuickAddKind;
  structure: SeriesStructure;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const numberId = useId();
  const [keepGoing, setKeepGoing] = useState(true);
  const [lastSaved, setLastSaved] = useState<string | null>(null);
  const [state, action, pending] = useActionState(async (previous: ActionResult, form: FormData) => {
    const result = await saveMedia(previous, form);
    if (result.saved) setLastSaved(String(form.get("title") ?? ""));
    return result;
  }, {});
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const episode = kind === "episode";
  const season = structure.seasons.find((item) => item.id === structure.expandedSeasonId);
  const next = episode ? structure.nextEpisode : null;
  const number = episode ? (next?.number ?? 1) : structure.nextSeasonNumber;
  const unit = episode ? "集" : "季";
  const parentId = episode ? structure.expandedSeasonId : structure.show.id;
  if (!parentId) return null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={heading}
      className="admin-quick-dialog"
      onClose={onClose}
      onCancel={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      <div un-flex="~" un-items="start" un-justify="between" un-gap="4" un-m="b-5">
        <div un-min="w-0" un-space="y-2.5">
          <h2 id={heading} un-text="xl white" un-font="semibold">
            新增{episode ? "单集" : "季"}
          </h2>
          <p un-flex="~ wrap" un-items="center" un-gap="1.5" un-text="sm fg-muted">
            <span
              un-p="x-2.5 y-0.5"
              un-text="xs sky-300"
              un-font="semibold"
              un-bg="sky-500/10"
              un-border="~ sky-500/25"
              un-rounded="full"
            >
              {structure.show.title}
            </span>
            {episode && season && (
              <>
                <span className="i-material-symbols-chevron-right-rounded" un-size="4" aria-hidden="true" />
                <span
                  un-p="x-2.5 y-0.5"
                  un-text="xs amber-300"
                  un-font="semibold"
                  un-bg="amber-500/10"
                  un-border="~ amber-500/25"
                  un-rounded="full"
                >
                  第 {season.number} 季
                </span>
              </>
            )}
            {episode && next?.afterTitle && (
              <span un-m="l-1" un-break="words">
                接在「{next.afterTitle}」之后
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          aria-label="关闭"
          disabled={pending}
          className="!min-h-9 !px-2.5"
          onClick={() => dialog.current?.close()}
        >
          <span className="i-material-symbols-close-rounded" un-size="5" aria-hidden="true" />
        </button>
      </div>
      {lastSaved !== null && state.saved && (
        <ActionNotice state={state} saved={`已新增「${lastSaved}」，继续填写第 ${formatCount(number)} ${unit}。`} />
      )}
      {/* 保存后侧栏刷新，编号随之变化；以编号为 key 重建表单，清空上一条的输入。 */}
      <form
        key={`${kind}:${number}`}
        action={action}
        onSubmit={(event) => {
          if (!keepGoing && !mayLeaveEditor()) event.preventDefault();
        }}
      >
        <fieldset disabled={pending} un-space="y-4">
          <legend className="sr-only">新增{episode ? "单集" : "季"}资料</legend>
          <input type="hidden" name="id" value="" />
          <input type="hidden" name="type" value={episode ? "tv_episode" : "tv_season"} />
          <input type="hidden" name="parent_id" value={parentId} />
          <input type="hidden" name="after" value={keepGoing ? "continue" : "open"} />
          <div un-grid="~" un-gap="4" un-sm="grid-cols-2">
            {/* 「第」「集」只作视觉提示，放在 label 之外，字段名称只含标签文字。 */}
            <div un-grid="~" un-gap="[.45rem]" un-min="w-0">
              <label htmlFor={numberId}>{episode ? "集编号" : "季编号（特别篇可填 0）"}</label>
              <span un-flex="~" un-relative="~" un-items="center">
                <span
                  aria-hidden="true"
                  un-absolute="~"
                  un-left="3.5"
                  un-text="sm fg-muted"
                  un-pointer-events="none"
                  un-select="none"
                >
                  第
                </span>
                <input
                  id={numberId}
                  name="number"
                  type="number"
                  min="0"
                  max="100000"
                  step="1"
                  required
                  defaultValue={number}
                  className="!pl-9 !pr-10"
                  un-font="mono semibold"
                />
                <span
                  aria-hidden="true"
                  un-absolute="~"
                  un-right="3.5"
                  un-text="sm fg-muted"
                  un-pointer-events="none"
                  un-select="none"
                >
                  {unit}
                </span>
              </span>
            </div>
            {episode && (
              <label>
                发行日期
                <input name="release_date" type="date" defaultValue={next?.releaseDate ?? ""} un-font="mono" />
              </label>
            )}
          </div>
          {episode && next && (
            <p un-m="t--2" un-text="xs fg-muted">
              {dateHints[next.dateBasis]}
            </p>
          )}
          <label>
            标题
            <input
              name="title"
              required
              maxLength={300}
              autoFocus
              placeholder={episode ? "单集标题" : `第 ${number} 季`}
              defaultValue={episode ? "" : `第 ${number} 季`}
            />
          </label>
          <label>
            其他标题
            <input name="alternate_title" maxLength={300} placeholder="外文原名或别名（可选）" />
          </label>
          {episode && (
            <div un-grid="~" un-gap="4" un-sm="grid-cols-2">
              <label>
                时长（分钟）
                <input
                  name="runtime"
                  type="number"
                  min="0"
                  max="100000"
                  step="any"
                  defaultValue={next?.runtime ?? ""}
                  un-font="mono"
                />
              </label>
              <label>
                评分（可留空）
                <input
                  name="rating"
                  type="number"
                  min="0"
                  max="10"
                  step="0.1"
                  placeholder="填写即标为看过"
                  un-font="mono"
                />
              </label>
            </div>
          )}
          <label>
            简介
            <textarea name="summary" rows={3} maxLength={20000} placeholder="输入剧情梗概…" />
          </label>
          <ActionNotice state={state} />
          <div un-flex="~ wrap" un-items="center" un-justify="between" un-gap="3" un-p="t-4" un-border="t white/10">
            <label className="!flex !items-center !gap-2.5 !font-normal" un-text="sm neutral-200">
              <input
                type="checkbox"
                checked={keepGoing}
                onChange={(event) => setKeepGoing(event.target.checked)}
                className="!size-4.5 !min-w-0 !p-0"
                un-accent="[var(--accent)]"
              />
              保存后继续新增第 {formatCount(number + 1)} {unit}
            </label>
            <div un-flex="~" un-gap="3">
              <button type="button" onClick={() => dialog.current?.close()}>
                取消
              </button>
              <button type="submit" className="admin-primary">
                {pending ? "正在保存…" : `保存${episode ? "单集" : "季"}`}
              </button>
            </div>
          </div>
        </fieldset>
      </form>
      <p un-m="t-4" un-text="xs fg-muted">
        需要填写完整资料？
        <Link
          href={`/manage/media/new?type=${episode ? "tv_episode" : "tv_season"}&parent=${parentId}`}
          un-text="neutral-200"
          un-underline="~"
          un-hover="text-white"
        >
          打开完整表单 →
        </Link>
      </p>
    </dialog>
  );
}
