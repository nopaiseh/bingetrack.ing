"use client";

import FilterChip from "@/components/search/FilterChip";
import { toggleSearchFilter } from "@/components/search/search-filters";
import {
  CREDIT_ROLE_OPTIONS,
  EMPTY_FILTERS,
  optionLabel,
  STATUS_OPTIONS,
  statusFilterLabel,
} from "@/components/search/search-model";
import type { SearchFilters } from "@/lib/api/search-state";

/** 已选条件标签。分类由标签栏管理，不在此出现；排序不在这里出现；清空时保留当前分类与排序。 */
export default function ActiveFilterBar({
  filters,
  setFilters,
  genreOptions,
  regionOptions,
  languageOptions,
}: {
  filters: SearchFilters;
  setFilters: (update: SearchFilters | ((previous: SearchFilters) => SearchFilters)) => void;
  genreOptions: string[];
  regionOptions: string[];
  languageOptions: string[];
}) {
  const selectedTypes = filters.type ?? [];
  const creditRoleOptions = CREDIT_ROLE_OPTIONS.map((option) => ({ value: option.value, label: option.label }));
  return (
    <div
      un-flex="~ wrap"
      un-items="center"
      un-gap="2"
      un-p="x-4 y-2.5"
      un-m="t-3"
      un-bg="white/5"
      un-border="~ white/10"
      un-rounded="xl"
    >
      <span
        un-flex="~"
        un-items="center"
        un-gap="1.5"
        un-m="r-1"
        un-text="xs fg-subtle"
        un-font="semibold"
        un-tracking="wider"
      >
        <span
          className="i-material-symbols-filter-alt-outline-rounded"
          un-inline-block="~"
          un-size="3.5"
          un-text="[var(--accent)]"
          aria-hidden="true"
        />
        已选条件:
      </span>

      {filters.creditRole?.map((role) => (
        <FilterChip
          key={`chip-credit-${role}`}
          category="人物"
          label={optionLabel(creditRoleOptions, role)}
          accent
          onRemove={() =>
            setFilters((prev) =>
              toggleSearchFilter(
                prev,
                "creditRole",
                role,
                true,
                creditRoleOptions.map((option) => option.value),
              ),
            )
          }
        />
      ))}
      {filters.status?.map((s) => (
        <FilterChip
          key={`chip-status-${s}`}
          category="状态"
          label={statusFilterLabel(s, selectedTypes)}
          accent
          onRemove={() =>
            setFilters((prev) =>
              toggleSearchFilter(
                prev,
                "status",
                s,
                true,
                STATUS_OPTIONS.map((option) => option.value),
              ),
            )
          }
        />
      ))}
      {filters.genre?.map((g) => (
        <FilterChip
          key={`chip-genre-${g}`}
          category="类型"
          label={g}
          onRemove={() => setFilters((prev) => toggleSearchFilter(prev, "genre", g, true, genreOptions))}
        />
      ))}
      {filters.region?.map((r) => (
        <FilterChip
          key={`chip-region-${r}`}
          category="地区"
          label={r}
          onRemove={() => setFilters((prev) => toggleSearchFilter(prev, "region", r, true, regionOptions))}
        />
      ))}
      {filters.language?.map((l) => (
        <FilterChip
          key={`chip-language-${l}`}
          category="语言"
          label={l}
          onRemove={() => setFilters((prev) => toggleSearchFilter(prev, "language", l, true, languageOptions))}
        />
      ))}
      {filters.seriesName?.map((name) => (
        <FilterChip
          key={`chip-series-${name}`}
          category="系列"
          label={name}
          onRemove={() => setFilters((prev) => ({ ...prev, seriesName: [] }))}
        />
      ))}

      {filters.year?.some(Boolean) && (
        <span
          un-inline-flex="~"
          un-items="center"
          un-gap="1"
          un-p="x-2.5 y-1"
          un-text="xs white"
          un-font="medium"
          un-bg="white/10"
          un-border="~ white/15"
          un-rounded="md"
          un-shadow="xs"
        >
          <span un-text="fg-muted">年份:</span>
          <span>
            {filters.year[0] && filters.year[1]
              ? `${filters.year[0]} - ${filters.year[1]}`
              : filters.year[0]
                ? `${filters.year[0]} 年起`
                : `截至 ${filters.year[1]} 年`}
          </span>
          <button
            type="button"
            aria-label="清除年份筛选"
            onClick={() => setFilters((prev) => ({ ...prev, year: [] }))}
            un-p="0.5"
            un-m="l-0.5"
            un-text="fg-secondary"
            un-rounded="~"
            un-transition="colors"
            un-hover="bg-white/15 text-white"
          >
            <span className="i-material-symbols-close-rounded" un-inline-block="~" un-size="3" aria-hidden="true" />
          </button>
        </span>
      )}

      <button
        type="button"
        onClick={() =>
          setFilters({
            ...EMPTY_FILTERS,
            type: filters.type || EMPTY_FILTERS.type,
            sort: filters.sort || EMPTY_FILTERS.sort,
          })
        }
        un-inline-flex="~"
        un-items="center"
        un-gap="1"
        un-p="x-2 y-1"
        un-m="l-auto"
        un-text="xs fg-secondary"
        un-transition="colors"
        un-cursor="pointer"
        un-hover="text-fg"
      >
        <span className="i-material-symbols-restart-alt-rounded" un-inline-block="~" un-size="3.5" aria-hidden="true" />
        清空筛选
      </button>
    </div>
  );
}
