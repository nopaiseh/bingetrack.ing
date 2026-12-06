import Image from "next/image";
import { Suspense } from "react";
import { BackLink } from "@/components/MediaBackLink";
import LetterTile from "@/components/LetterTile";
import type { PersonDetail } from "@/lib/types/person";
import PersonBackLink from "@/components/PersonBackLink";

/** 人物页头：姓名 + 头像（无则字块）。people 表暂无头像列。 */
export default function PersonDetailHeader({ person }: { person: PersonDetail }) {
  const alternate = person.alternate_name && person.alternate_name !== person.name ? person.alternate_name : null;

  return (
    <header className="page-top" un-container="~" un-max="w-7xl" un-p="x-4 b-8" un-m="x-auto" un-sm="px-6" un-lg="px-8">
      <Suspense fallback={<BackLink href="/search" label="返回搜索页" />}>
        <PersonBackLink />
      </Suspense>

      <div un-flex="~" un-items="center" un-gap="4" un-sm="gap-5">
        <div
          un-relative="~"
          un-shrink="0"
          un-overflow="hidden"
          un-aspect="square"
          un-w="20"
          un-rounded="full"
          un-sm="w-24"
        >
          {person.photo_url ? (
            <Image src={person.photo_url} alt="" fill sizes="96px" un-object="cover" preload fetchPriority="high" />
          ) : (
            <LetterTile title={person.name} avatar className="!size-full !rounded-full" decorative />
          )}
        </div>
        <div un-flex="1" un-min="w-0">
          <h1 un-text="balance 3xl fg" un-font="semibold" un-tracking="tight" un-break="words" un-sm="text-4xl">
            {person.name}
          </h1>
          {alternate ? (
            <p un-m="t-1" un-text="sm fg-secondary">
              {alternate}
            </p>
          ) : null}
        </div>
      </div>
    </header>
  );
}
