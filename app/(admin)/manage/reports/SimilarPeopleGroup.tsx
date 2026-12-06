"use client";
import Link from "next/link";
import { useActionState, useId, useRef, useState } from "react";
import { dismissSimilarPeople, mergePeople } from "../report-actions";
import { ActionNotice } from "../StatusModal";

export type SimilarPerson = { id: string; name: string; alias: string | null; works: number };

/** 默认保留有别名、作品较多的人物；都相同时保留第一位。 */
function suggestKeep(people: SimilarPerson[]) {
  return [...people].sort((a, b) => Number(Boolean(b.alias)) - Number(Boolean(a.alias)) || b.works - a.works)[0].id;
}

/** 一组疑似重复的人物：选择保留哪一位后合并其余人物，或标记为不是同一人，之后不再出现。 */
export default function SimilarPeopleGroup({ people }: { people: SimilarPerson[] }) {
  const [keep, setKeep] = useState(() => suggestKeep(people));
  const [mergeState, mergeAction, merging] = useActionState(mergePeople, {});
  const [dismissState, dismissAction, dismissing] = useActionState(dismissSimilarPeople, {});
  const confirm = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const confirmHeading = useId();
  const kept = people.find((person) => person.id === keep)!;
  const removed = people.filter((person) => person.id !== keep);
  const movedWorks = removed.reduce((sum, person) => sum + person.works, 0);
  const label = (person: SimilarPerson) => `${person.name}（${person.alias ?? "未填别名"}）`;
  const busy = merging || dismissing;

  return (
    <article aria-labelledby={heading} className="surface-panel" un-p="5" un-space="y-4" un-rounded="2xl" un-sm="p-6">
      <h2 id={heading} un-text="base white" un-font="semibold">
        {people[0].name}{" "}
        <span un-text="sm fg-muted" un-font="mono normal">
          {people.length} 位
        </span>
      </h2>
      <fieldset disabled={busy} un-space="y-2">
        <legend un-m="b-4" un-text="sm fg-muted">
          选择要保留的人物，其余人物的演职关联会并入他，然后删除。
        </legend>
        {people.map((person) => (
          <div
            key={person.id}
            className={`flex items-center gap-3 rounded-xl border pr-3.5 transition-colors ${keep === person.id ? "border-[var(--accent-border)] bg-[var(--accent-soft)]" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}
          >
            <label
              className="!flex !items-center !gap-3 !font-normal"
              un-flex="1"
              un-min="w-0"
              un-p="y-3 l-3.5"
              un-cursor="pointer"
            >
              <input
                type="radio"
                name={`${heading}-keep`}
                checked={keep === person.id}
                onChange={() => setKeep(person.id)}
                className="!size-4.5 !min-w-0 !p-0"
                un-shrink="0"
                un-accent="[var(--accent)]"
              />
              <span un-flex="1" un-min="w-0">
                <span un-block="~" un-text="white" un-font="medium">
                  {person.name}
                </span>
                <span un-block="~" un-text="sm fg-muted">
                  {person.alias ?? "未填别名"}
                </span>
              </span>
              <span un-text="sm fg-secondary" un-font="mono" un-whitespace="nowrap">
                {person.works} 部作品
              </span>
              {keep === person.id && (
                <span
                  un-p="x-2.5 y-0.5"
                  un-text="xs [var(--accent-light)]"
                  un-border="~ [var(--accent-border)]"
                  un-rounded="full"
                >
                  保留
                </span>
              )}
            </label>
            <Link
              href={`/manage/references/people/${person.id}`}
              aria-label={`查看${label(person)}的资料`}
              un-text="sm fg-secondary"
              un-hover="text-white"
            >
              资料 →
            </Link>
          </div>
        ))}
      </fieldset>
      <ActionNotice state={mergeState.error ? mergeState : dismissState} />
      <div un-flex="~ wrap" un-items="center" un-justify="end" un-gap="3">
        <form action={dismissAction}>
          {people.map((person) => (
            <input key={person.id} type="hidden" name="person" value={person.id} />
          ))}
          <button type="submit" disabled={busy}>
            {dismissing ? "正在标记…" : "不是同一人"}
          </button>
        </form>
        <button type="button" className="admin-primary" disabled={busy} onClick={() => confirm.current?.showModal()}>
          合并到「{kept.alias ? label(kept) : kept.name}」
        </button>
      </div>

      <dialog
        ref={confirm}
        aria-labelledby={confirmHeading}
        className="admin-quick-dialog"
        onCancel={(event) => {
          if (merging) event.preventDefault();
        }}
      >
        <h2 id={confirmHeading} un-text="xl white" un-font="semibold">
          合并到「{label(kept)}」？
        </h2>
        <p un-m="y-4" un-text="sm fg-secondary" un-leading="6">
          将把 {removed.map(label).join("、")} 的 <span un-font="mono">{movedWorks}</span> 部作品的演职关联并入「
          {label(kept)}」，然后删除{removed.length > 1 ? "这些人物" : "这位人物"}。
          同一作品同一职务已存在时保留原记录，只补上缺少的角色名。
          {!kept.alias && removed.some((person) => person.alias) ? "保留的人物没有别名，会沿用被合并者的别名。" : ""}
          此操作无法撤销。
        </p>
        <form action={mergeAction} un-flex="~ wrap" un-justify="end" un-gap="3">
          <input type="hidden" name="keep" value={keep} />
          {removed.map((person) => (
            <input key={person.id} type="hidden" name="remove" value={person.id} />
          ))}
          <button type="button" disabled={merging} onClick={() => confirm.current?.close()}>
            取消
          </button>
          <button type="submit" className="admin-primary" disabled={merging}>
            {merging ? "正在合并…" : "确认合并"}
          </button>
        </form>
      </dialog>
    </article>
  );
}
