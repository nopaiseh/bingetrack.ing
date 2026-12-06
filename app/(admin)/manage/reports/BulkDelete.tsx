"use client";
import { useActionState } from "react";
import { deleteUnused } from "../report-actions";
import { ActionNotice } from "../StatusModal";

/** 批量删除闲置资料；须输入当前数量确认，服务端再核对一次。 */
export default function BulkDelete({ report, count, unit }: { report: string; count: number; unit: string }) {
  const [state, action, pending] = useActionState(deleteUnused, {});
  return (
    <section
      aria-labelledby="bulk-delete-title"
      un-p="5"
      un-m="t-8"
      un-space="y-4"
      un-bg="red-900/15"
      un-border="~ red-400/30"
      un-rounded="2xl"
      un-sm="p-6"
    >
      <h2 id="bulk-delete-title" un-flex="~" un-items="center" un-gap="2.5" un-text="base red-200" un-font="semibold">
        <span className="i-material-symbols-warning-rounded" un-size="5" aria-hidden="true" />
        全部删除
      </h2>
      <p un-text="sm fg-secondary" un-leading="6">
        将永久删除全部 <span un-font="mono">{count}</span> {unit}
        ，包括不在当前页的项目。它们没有关联任何作品，删除不影响影视与观看记录。此操作无法撤销。
      </p>
      <form action={action} un-space="y-4">
        <input type="hidden" name="report" value={report} />
        <div un-flex="~ wrap" un-items="end" un-gap="3">
          <label un-w="full" un-sm="w-72">
            输入数量 {count} 以确认删除
            <input
              name="confirm_count"
              required
              inputMode="numeric"
              disabled={pending}
              autoComplete="off"
              un-font="mono"
            />
          </label>
          <button disabled={pending} className="admin-danger">
            {pending ? "正在删除…" : "永久删除"}
          </button>
        </div>
        <ActionNotice state={state} />
      </form>
    </section>
  );
}
