import { Button, SegmentedControl, Sheet, Slider } from "glisse";
import { CATALOG_ITEMS, isMovieCatalog, REGION_ITEMS } from "../constants";
import type { CatalogId, DramaFilters, Genre } from "../types";
import { GlassSelect } from "./GlassSelect";

interface FilterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: DramaFilters;
  genres: Genre[];
  onChange: (patch: Partial<DramaFilters>) => void;
  onReset: () => void;
}

const PROVIDER_ITEMS = [
  { value: "all", label: "All Platforms" },
  { value: "8", label: "Netflix" },
  { value: "9|119", label: "Amazon Prime Video" },
  { value: "337", label: "Disney+" },
  { value: "350", label: "Apple TV+" },
  { value: "638", label: "Rakuten Viki" },
];

const YEAR_ITEMS = [
  { value: "", label: "All Years" },
  { value: "2026", label: "2026" },
  { value: "2025", label: "2025" },
  { value: "2024", label: "2024" },
  { value: "2023", label: "2023" },
  { value: "2022", label: "2022" },
  { value: "2020s", label: "2020s (2020–Now)" },
  { value: "2010s", label: "2010s Classics" },
];

export function FilterSheet({
  open,
  onOpenChange,
  filters,
  genres,
  onChange,
  onReset,
}: FilterSheetProps) {
  const genreItems = [
    { value: "", label: "All Genres" },
    ...genres.map((g) => ({ value: String(g.id), label: g.name })),
  ];

  const isMovie = isMovieCatalog(filters.catalog);

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      handle
      closeButton
      title="Filters & Sort"
      action={
        <Button variant="filled" tint="#e93922" size="sm" onClick={() => onOpenChange(false)}>
          Done
        </Button>
      }
    >
      <div className="sheet-stack" style={{ paddingInline: 4 }}>
        <div className="filter-group">
          <span className="filter-label">Catalog</span>
          <GlassSelect
            value={filters.catalog}
            onValueChange={(val) =>
              onChange({ catalog: val as CatalogId, genre: "", status: "all", page: 1 })
            }
            items={CATALOG_ITEMS}
          />
        </div>

        <div className="filter-group">
          <span className="filter-label">Sort By</span>
          <GlassSelect
            value={filters.sort_by}
            onValueChange={(val) => onChange({ sort_by: val, page: 1 })}
            items={[
              { value: "popularity.desc", label: "Popular" },
              { value: "vote_average.desc", label: "Top Rated" },
              { value: "first_air_date.desc", label: "Newest" },
              { value: "upcoming", label: "Upcoming" },
              { value: "first_air_date.asc", label: "Classics" },
            ]}
          />
        </div>

        <div className="filter-group">
          <span className="filter-label">Streaming Platform</span>
          <GlassSelect
            value={filters.provider}
            onValueChange={(val) => onChange({ provider: val, page: 1 })}
            items={PROVIDER_ITEMS}
          />
        </div>

        <div className="filter-group">
          <span className="filter-label">Genre / Category</span>
          <GlassSelect
            value={filters.genre}
            onValueChange={(val) => onChange({ genre: val, page: 1 })}
            items={genreItems}
          />
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 12,
          }}
        >
          <div className="filter-group">
            <span className="filter-label">Release Year</span>
            <GlassSelect
              value={filters.year}
              onValueChange={(val) => onChange({ year: val, page: 1 })}
              items={YEAR_ITEMS}
            />
          </div>

          <div className="filter-group">
            <span className="filter-label">Watch Region</span>
            <GlassSelect
              value={filters.region}
              onValueChange={(val) => onChange({ region: val, page: 1 })}
              items={REGION_ITEMS}
            />
          </div>
        </div>

        <div className="filter-group">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="filter-label">Minimum Rating</span>
            <span style={{ fontSize: 13, fontWeight: 700, color: "#fbbf24" }}>
              {filters.min_rating > 0 ? `${filters.min_rating.toFixed(1)}+ ★` : "Any"}
            </span>
          </div>
          <Slider
            min={0}
            max={9}
            step={0.5}
            value={filters.min_rating}
            onValueChange={(val) => onChange({ min_rating: val, page: 1 })}
            aria-label="Minimum rating"
          />
        </div>

        {!isMovie && (
          <div className="filter-group">
            <span className="filter-label">Airing Status</span>
            <SegmentedControl
              key={open ? "status-open" : "status-closed"}
              size="md"
              style={{ alignSelf: "flex-start" }}
              value={filters.status}
              onValueChange={(val) => onChange({ status: val, page: 1 })}
              items={[
                { value: "all", label: "All" },
                { value: "returning", label: "Ongoing" },
                { value: "ended", label: "Completed" },
              ]}
            />
          </div>
        )}

        <Button
          variant="glass"
          destructive
          size="lg"
          onClick={() => {
            onReset();
            onOpenChange(false);
          }}
        >
          Reset All Filters
        </Button>
      </div>
    </Sheet>
  );
}
