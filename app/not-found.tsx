import { BackLink } from "@/components/MediaBackLink";

/** 展示未找到页面提示，并提供返回首页的入口。 */
export default function NotFound() {
  return (
    <div
      un-flex="~ col"
      un-items="center"
      un-justify="center"
      un-w="full"
      un-min="h-screen"
      un-text="white"
      un-bg="[var(--canvas)]"
    >
      <div un-flex="~ col" un-items="center" un-gap="6" un-p="x-6" un-text="center" un-animate="fade-in">
        <h1 un-text="7xl fg" un-font="black" un-tracking="tight" un-md="text-9xl">
          404
        </h1>

        <div un-space="y-2">
          <h2 un-text="2xl" un-font="bold" un-md="text-3xl">
            页面未找到
          </h2>
          <p un-max="w-md" un-m="x-auto" un-text="fg-muted sm" un-md="text-base">
            你似乎来到了一个不存在的维度。该页面可能已被移除，或者你输入了错误的地址。
          </p>
        </div>

        <BackLink href="/" label="返回首页" className="mt-4" />
      </div>
    </div>
  );
}
