"use client";
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { mayLeaveEditor } from "@/lib/admin/navigation";
import { referenceTypes } from "@/lib/admin/catalog";
import ReferenceForm from "./ReferenceForm";
import StatusModal from "../StatusModal";
/** 类型、地区与语言用原生弹窗快速维护，完整详情仍有独立可访问地址。 */
export default function ReferenceQuickEdit({
  kind,
  item,
  count,
}: {
  kind: "genres" | "regions" | "languages";
  item?: { id: string; name: string };
  count?: number;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<{ message: string; id: number } | null>(null);
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  const heading = useId();
  return (
    <>
      <button className={item ? "!min-h-9 !px-3 !py-1" : "admin-primary"} onClick={() => setOpen(true)}>
        {item ? "编辑" : `新增${referenceTypes[kind].label}`}
      </button>
      <dialog
        ref={dialog}
        onClose={() => setOpen(false)}
        aria-labelledby={heading}
        className="admin-quick-dialog"
        onCancel={(event) => {
          if (!mayLeaveEditor()) event.preventDefault();
        }}
      >
        <div un-flex="~" un-items="center" un-justify="between" un-gap="4" un-m="b-5">
          <h2 id={heading} un-text="xl white" un-font="semibold">
            {item ? "编辑" : "新增"}
            {referenceTypes[kind].label}
          </h2>
          <button
            aria-label="关闭编辑"
            onClick={() => {
              if (mayLeaveEditor()) dialog.current?.close();
            }}
          >
            ×
          </button>
        </div>
        {open && (
          <ReferenceForm
            kind={kind}
            item={item}
            count={count}
            onSaved={() => {
              setOpen(false);
              setSaved({ message: `${referenceTypes[kind].label}保存成功，关联作品已同步更新。`, id: Date.now() });
            }}
          />
        )}
        {item && (
          <Link href={`/manage/references/${kind}/${item.id}`} un-inline-block="~" un-m="t-5" un-text="sm fg-secondary">
            查看关联作品 →
          </Link>
        )}
      </dialog>
      {saved && <StatusModal key={saved.id} message={saved.message} onClose={() => setSaved(null)} />}
    </>
  );
}
