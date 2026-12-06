import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ClearConfirmParams } from "@/app/auth/confirm/ClearConfirmParams";
import { readConfirmQuery } from "@/lib/auth/confirm-link";

export const dynamic = "force-dynamic";

// 不要把 Referrer-Policy 设成 no-referrer：Chrome 会因此在表单 POST 里发送 Origin: null，同源确认会被拒。
export const metadata: Metadata = {
  title: "确认登录",
  robots: { index: false, follow: false },
};

/** 只展示确认按钮。验证放在 POST，避免链接预览或预取消耗一次性凭证。 */
export default async function ConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{
    token_hash?: string | string[];
    type?: string | string[];
    next?: string | string[];
  }>;
}) {
  const parsed = readConfirmQuery(await searchParams);
  if (!parsed.ok) redirect("/?authError=link");

  return (
    <div
      un-flex="~"
      un-container="~"
      un-items="center"
      un-justify="center"
      un-min="h-[70vh]"
      un-max="w-3xl"
      un-p="x-6 y-24"
      un-m="x-auto"
    >
      <section
        className="surface-panel"
        un-w="full"
        un-max="w-lg"
        un-p="8"
        un-text="center"
        un-rounded="2xl"
        un-sm="p-12"
      >
        <h1 un-text="2xl white" un-font="bold" un-sm="text-3xl">
          确认登录
        </h1>
        <p un-max="w-md" un-m="x-auto t-3" un-text="sm fg-muted" un-leading="6">
          继续后才会验证这封一次性登录链接。
        </p>
        <ClearConfirmParams />
        <form method="post" action="/auth/confirm" autoComplete="off" un-m="t-8">
          <input type="hidden" name="token_hash" value={parsed.tokenHash} />
          <input type="hidden" name="type" value={parsed.type} />
          <input type="hidden" name="next" value={parsed.next} />
          <button
            type="submit"
            className="button-accent"
            un-inline-flex="~"
            un-items="center"
            un-justify="center"
            un-w="full"
            un-h="12"
            un-p="x-7"
            un-text="sm"
            un-font="bold"
            un-rounded="full"
            un-active="scale-[0.98]"
          >
            Continue / 继续登录
          </button>
        </form>
      </section>
    </div>
  );
}
