import Link from "next/link";
import LetterTile from "@/components/LetterTile";
import SectionHeader from "@/components/SectionHeader";
import { SONG_CREDIT_SECTION_LABELS } from "@/lib/song/credit-labels";
import { publicPersonDetailPath } from "@/lib/media-types";
import type { SongCreditPerson, SongCreditRole, SongDetail } from "@/lib/types/song";

/** 方案 C 演职只展示演唱／作曲／作词三张卡。 */
const CREDIT_CARD_ROLES = ["artist", "composer", "lyricist"] as const satisfies readonly SongCreditRole[];

function PersonLinks({ people, currentSongId }: { people: readonly SongCreditPerson[]; currentSongId: string }) {
  const from = encodeURIComponent(`/music/${currentSongId}`);
  return (
    <ul un-m="t-2" un-space="y-1">
      {people.map((person) => (
        <li key={`${person.id}-${person.name}`}>
          <Link
            href={`${publicPersonDetailPath(person.id)}?from=${from}`}
            className="focus-ring"
            un-flex="~"
            un-items="center"
            un-gap="2.5"
            un-min="h-11"
            un-p="x-1"
            un-rounded="xl"
            un-transition="colors"
            un-hover="bg-[var(--surface-3)]"
          >
            <LetterTile title={person.name} avatar />
            <span un-min="w-0" un-text="sm fg" un-font="semibold" un-truncate="~">
              {person.name}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 歌曲演职：演唱／作曲／作词三卡；人物链到公开人物页（带 from）。 */
export default function SongCreditsSection({
  credits,
  currentSongId,
}: {
  credits: SongDetail["credits"];
  currentSongId: string;
}) {
  const groups = CREDIT_CARD_ROLES.map((role) => {
    const people = credits[role] ?? [];
    if (people.length === 0) return null;
    return { role, label: SONG_CREDIT_SECTION_LABELS[role], people };
  }).filter(
    (group): group is { role: (typeof CREDIT_CARD_ROLES)[number]; label: string; people: SongCreditPerson[] } =>
      group != null,
  );

  if (groups.length === 0) return null;

  return (
    <section aria-labelledby="song-credits-heading">
      <SectionHeader id="song-credits-heading" title="演职" />
      <ul className="card-gap" un-grid="~ cols-1" un-sm="grid-cols-3">
        {groups.map(({ role, label, people }) => (
          <li key={role} className="surface-panel card-pad" un-min="w-0" un-rounded="2xl">
            <h3 un-text="sm fg-muted" un-font="medium">
              {label}
            </h3>
            <PersonLinks people={people} currentSongId={currentSongId} />
          </li>
        ))}
      </ul>
    </section>
  );
}
