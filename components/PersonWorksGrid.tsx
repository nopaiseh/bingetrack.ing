import Image from "next/image";
import Link from "next/link";
import LetterTile from "@/components/LetterTile";
import SectionHeader from "@/components/SectionHeader";
import { albumReleaseKindLabel } from "@/lib/album-display";
import { publicPathForDbType } from "@/lib/media-types";
import type { PersonRoleGroup, PersonWorkItem } from "@/lib/types/person";

function yearOf(date: string | null): string {
  return String(date ?? "").match(/\d{4}/)?.[0] ?? "";
}

function workHref(item: PersonWorkItem, personId: string): string | null {
  const path = publicPathForDbType(item.type, item.id);
  if (!path) return null;
  return `${path}?from=${encodeURIComponent(`/people/${personId}`)}`;
}

function WorkCard({ item, personId }: { item: PersonWorkItem; personId: string }) {
  const href = workHref(item, personId);
  const year = yearOf(item.release_date);
  const kindLabel = albumReleaseKindLabel(item.release_kind);
  const subtitle = [item.character, kindLabel, year].filter(Boolean).join(" · ");
  const isSquare = item.type === "album" || item.type === "music";

  const body = (
    <>
      <span className={`relative block w-full overflow-hidden rounded-lg ${isSquare ? "aspect-square" : "aspect-2/3"}`}>
        {item.cover_url ? (
          <Image src={item.cover_url} alt="" fill sizes="(max-width:640px) 33vw, 160px" un-object="cover" />
        ) : (
          <LetterTile title={item.title} decorative />
        )}
      </span>
      <span un-block="~" un-min="h-10" un-m="t-2">
        <span un-text="sm fg" un-font="medium" un-line-clamp="2">
          {item.title}
        </span>
        {subtitle ? (
          <span un-block="~" un-m="t-0.5" un-text="xs fg-muted" un-truncate="~">
            {subtitle}
          </span>
        ) : null}
      </span>
    </>
  );

  if (!href) {
    return <div un-min="w-0">{body}</div>;
  }

  return (
    <Link href={href} className="focus-ring interactive-control" un-min="w-0" un-rounded="lg">
      {body}
    </Link>
  );
}

/** 人物作品封面栅格；空分组不渲染。 */
export function PersonRoleWorksSection({
  heading,
  headingId,
  groups,
  personId,
}: {
  heading: string;
  headingId: string;
  groups: readonly PersonRoleGroup[];
  personId: string;
}) {
  const visible = groups.filter((group) => group.items.length > 0);
  if (visible.length === 0) return null;

  return (
    <section aria-labelledby={headingId}>
      <SectionHeader id={headingId} title={heading} />
      <div className="section-stack">
        {visible.map((group) => (
          <div key={`${heading}-${group.role}`}>
            <h3 un-m="b-3" un-text="sm fg-muted" un-font="medium">
              {group.label}
            </h3>
            <ul className="card-gap" un-grid="~ cols-3" un-sm="grid-cols-4" un-md="grid-cols-5" un-lg="grid-cols-6">
              {group.items.map((item) => (
                <li key={`${group.role}-${item.id}`}>
                  <WorkCard item={item} personId={personId} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
