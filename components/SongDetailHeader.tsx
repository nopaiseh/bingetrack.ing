import { Suspense } from "react";
import { BackLink } from "@/components/MediaBackLink";
import ClampedCopy from "@/components/ClampedCopy";
import DetailHero from "@/components/DetailHero";
import SearchTag from "@/components/SearchTag";
import SongBackLink from "@/components/SongBackLink";
import { alternateTitleLabel } from "@/lib/alternate-title-label";
import type { SongDetail } from "@/lib/types/song";

/** 歌曲详情展台：方封面／字块、标题、又名／原名、类型与语言芯片；有简介则短截断。 */
export default function SongDetailHeader({ song }: { song: SongDetail }) {
  const alternate = song.alternate_title && song.alternate_title !== song.title ? song.alternate_title : null;
  const altLabel = alternateTitleLabel({ languages: song.languages });
  const genres = song.genres ?? [];
  const languages = song.languages ?? [];
  const summary = song.summary?.trim() || null;

  return (
    <header>
      <Suspense fallback={<BackLink href="/albums" label="返回音乐列表" />}>
        <SongBackLink />
      </Suspense>

      <DetailHero title={song.title} coverUrl={song.cover_url} square>
        {alternate ? (
          <p un-m="t-1" un-text="sm fg-secondary">
            <span un-text="fg-muted">{altLabel}</span> {alternate}
          </p>
        ) : null}
        {genres.length > 0 || languages.length > 0 ? (
          <div un-flex="~ wrap" un-gap="2" un-m="t-3" aria-label="类型与语言">
            {genres.map((name) => (
              <SearchTag key={`genre-${name}`} label={name} category="genre" />
            ))}
            {languages.map((name) => (
              <SearchTag key={`language-${name}`} label={name} category="language" />
            ))}
          </div>
        ) : null}
        {summary ? (
          <div un-m="t-4">
            <ClampedCopy text={summary} persistClamp lines={3} expandLabel="展开 ↓" collapseLabel="收起 ↑" />
          </div>
        ) : null}
      </DetailHero>
    </header>
  );
}
