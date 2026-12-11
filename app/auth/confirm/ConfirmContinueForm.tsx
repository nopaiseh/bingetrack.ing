import type { ConfirmNext, ConfirmType } from "@/lib/auth/confirm-params";

/** 确认按钮表单：凭证只进 POST body，不走查询串。 */
export function ConfirmContinueForm({
  tokenHash,
  type,
  next,
}: {
  tokenHash: string;
  type: ConfirmType;
  next: ConfirmNext;
}) {
  return (
    <form method="post" action="/auth/confirm" autoComplete="off" un-m="t-8">
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="next" value={next} />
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
  );
}
