import type { MediaCard } from "@/lib/types";

/** 图书目录四项统计：总量、在读、读过、想读。 */
export type BookStats = {
  total: number;
  inProgress: number;
  watched: number;
  wantToWatch: number;
};

/** 专辑目录五项统计：专辑总量／已听／在听／想听，以及单曲（music）总量。 */
export type AlbumStats = {
  total: number;
  watched: number;
  watching: number;
  want: number;
  trackTotal: number;
};

/** 电影目录单个类型横滑行。 */
export type MovieGenreRow = {
  name: string;
  items: MediaCard[];
};

/** 电影目录三行的可序列化结果（继续看下一部／高分／类型）。 */
export type MovieRowsData = {
  next: MediaCard[];
  top: MediaCard[];
  genres: MovieGenreRow[];
};

/** media_item_series 与系列名的扁平成员关系，供纯函数挑选。 */
export type MovieSeriesMembership = {
  seriesId: string;
  seriesName: string;
  mediaItemId: string;
  position: number | null;
};
