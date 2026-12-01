import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Compass,
  Flame,
  Info,
  Settings,
  SlidersHorizontal,
  Star,
  Trash2,
} from "lucide-react";
import { Button, Glass, SearchField, SegmentedControl, TabBar } from "glisse";
import { GlassSelect } from "./components/GlassSelect";
import { clearClientCache, fetchBootstrap, fetchDramas, fetchGenres, fetchTrending } from "./api";
import { DramaCard } from "./components/DramaCard";
import { DramaDetailSheet } from "./components/DramaDetailSheet";
import { FilterSheet } from "./components/FilterSheet";
import { SettingsModal } from "./components/SettingsModal";
import type { DramaFilters, DramaSummary, Genre } from "./types";

const DEFAULT_FILTERS: DramaFilters = {
  query: "",
  genre: "",
  provider: "all",
  region: "US",
  sort_by: "popularity.desc",
  year: "",
  min_rating: 0,
  status: "all",
  page: 1,
};

const PLATFORM_TABS = [
  { value: "all", label: "All" },
  { value: "8", label: "Netflix" },
  { value: "9|119", label: "Prime" },
  { value: "337", label: "Disney+" },
  { value: "350", label: "Apple TV+" },
  { value: "638", label: "Viki" },
];

const SAVED_STORAGE_KEY = "kdrama_saved_v1";

function loadSaved(): DramaSummary[] {
  try {
    const raw = localStorage.getItem(SAVED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DramaSummary[]) : [];
  } catch {
    return [];
  }
}

export function App() {
  const [tab, setTab] = useState("discover");
  const [filters, setFilters] = useState<DramaFilters>(DEFAULT_FILTERS);
  const [searchInput, setSearchInput] = useState("");
  const [genres, setGenres] = useState<Genre[]>([]);
  const [dramas, setDramas] = useState<DramaSummary[]>([]);
  const [trending, setTrending] = useState<DramaSummary[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [savedList, setSavedList] = useState<DramaSummary[]>(loadSaved);
  const [selectedDrama, setSelectedDrama] = useState<DramaSummary | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cacheNotice, setCacheNotice] = useState("");

  const hasBootstrapped = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(savedList));
    } catch {
      // ignore storage quota errors
    }
  }, [savedList]);

  const savedIds = useMemo(() => new Set(savedList.map((d) => d.id)), [savedList]);

  const toggleSave = useCallback((drama: DramaSummary) => {
    setSavedList((prev) => {
      const exists = prev.some((item) => item.id === drama.id);
      if (exists) return prev.filter((item) => item.id !== drama.id);
      return [drama, ...prev];
    });
  }, []);

  // Debounce search input -> filters.query
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.query === searchInput ? prev : { ...prev, query: searchInput, page: 1 }
      );
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Single-request bootstrap on initial mount; refresh trending on region change
  useEffect(() => {
    let cancelled = false;
    if (!hasBootstrapped.current) {
      setLoading(true);
      setError("");
      fetchBootstrap(filters.region)
        .then((res) => {
          if (cancelled) return;
          hasBootstrapped.current = true;
          setGenres(res.genres);
          setTrending(res.trending);
          setDramas(res.discover.results);
          setTotalPages(res.discover.total_pages);
          setTotalResults(res.discover.total_results);
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "Failed to load catalog");
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      fetchTrending(filters.region)
        .then((res) => {
          if (!cancelled) setTrending(res.results);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [filters.region]);

  // Ensure genres are always populated (even after StrictMode remounts)
  useEffect(() => {
    if (genres.length > 0) return;
    let cancelled = false;
    fetchGenres()
      .then((res) => {
        if (!cancelled) setGenres(res.genres);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [genres.length]);

  // Fetch filtered/paginated dramas on every filter change after initial bootstrap
  const isFirstFilterRun = useRef(true);
  useEffect(() => {
    if (isFirstFilterRun.current) {
      isFirstFilterRun.current = false;
      return;
    }

    let cancelled = false;
    const isLoadMore = filters.page > 1;
    if (isLoadMore) setLoadingMore(true);
    else setLoading(true);
    setError("");

    fetchDramas(filters)
      .then((res) => {
        if (cancelled) return;
        setTotalPages(res.total_pages);
        setTotalResults(res.total_results);
        setDramas((prev) => {
          if (isLoadMore) {
            const seen = new Set(prev.map((d) => d.id));
            return [...prev, ...res.results.filter((d) => !seen.has(d.id))];
          }
          return res.results;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load dramas");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [filters]);

  const updateFilters = useCallback((patch: Partial<DramaFilters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetFilters = useCallback(() => {
    setSearchInput("");
    setFilters((prev) => ({ ...DEFAULT_FILTERS, region: prev.region }));
  }, []);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.genre) count++;
    if (filters.provider !== "all") count++;
    if (filters.year) count++;
    if (filters.min_rating > 0) count++;
    if (filters.status !== "all") count++;
    if (filters.sort_by !== "popularity.desc") count++;
    return count;
  }, [filters]);

  const isFiltered =
    Boolean(filters.genre) ||
    filters.provider !== "all" ||
    Boolean(filters.year) ||
    filters.min_rating > 0 ||
    filters.status !== "all" ||
    filters.sort_by !== "popularity.desc";

  const heroDrama = isFiltered ? dramas[0] || trending[0] || null : trending[0] || dramas[0] || null;
  const showHero = tab === "discover" && !filters.query && Boolean(heroDrama);

  const displayedList = useMemo(() => {
    if (tab === "trending") return trending;
    if (tab === "saved") return savedList;
    return dramas;
  }, [tab, trending, savedList, dramas]);

  return (
    <>
      <div className="cinema-ambient" />

      <div className="app-shell">
        {/* Sticky Liquid Glass Header */}
        <header className="top-bar-wrap">
          <div className="container top-bar">
            <div className="top-bar-row">
              <div className="brand">
                <img src="/logo.svg?v=3" alt="DramaList" className="brand-full-logo" />
                <div className="brand-sub">{filters.region}</div>
              </div>

              <div className="mobile-only">
                <Button
                  variant="glass"
                  size="md"
                  icon={<SlidersHorizontal size={15} />}
                  onClick={() => setFilterOpen(true)}
                >
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                </Button>
              </div>
            </div>

            {/* Desktop Centered Navigation */}
            <nav className="desktop-nav" aria-label="Primary navigation">
              <SegmentedControl
                size="md"
                value={tab}
                onValueChange={(next) => {
                  setTab(next);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                items={[
                  { value: "discover", label: "Discover" },
                  { value: "trending", label: "Trending" },
                  { value: "saved", label: `Saved (${savedList.length})` },
                ]}
              />
            </nav>

            {/* Search + Desktop Filter/Settings */}
            <div className="desktop-search-actions">
              <div className="search-row" style={{ flex: 1 }}>
                <SearchField
                  size="md"
                  placeholder="Search K-dramas..."
                  value={searchInput}
                  onValueChange={(val) => {
                    setSearchInput(val);
                    if (tab !== "discover") setTab("discover");
                  }}
                  clearable
                />
              </div>
              <div className="desktop-only">
                <Button
                  variant="glass"
                  size="md"
                  icon={<SlidersHorizontal size={15} />}
                  onClick={() => setFilterOpen(true)}
                >
                  Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
                </Button>
                <Button
                  variant="glass"
                  size="md"
                  icon={<Settings size={15} />}
                  aria-label="Preferences"
                  onClick={() => setSettingsOpen(true)}
                />
              </div>
            </div>
          </div>
        </header>

        <main className="container">
          {/* Hero Spotlight */}
          {showHero && (
            <section className="hero-card">
              {(heroDrama.backdrop_url || heroDrama.poster_url) && (
                <img
                  src={heroDrama.backdrop_url || heroDrama.poster_url || ""}
                  alt={heroDrama.name}
                  className="hero-bg"
                  fetchPriority="high"
                />
              )}
              <div className="hero-scrim" />
              <div className="hero-content">
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Glass
                    variant="clear"
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      fontSize: 11,
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.06em",
                    }}
                  >
                    {isFiltered ? "Top Pick" : "#1 Trending"}
                  </Glass>
                  {heroDrama.vote_average > 0 && (
                    <Glass
                      variant="clear"
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Star size={12} fill="#fbbf24" color="#fbbf24" />
                      {heroDrama.vote_average.toFixed(1)}
                    </Glass>
                  )}
                  {heroDrama.year && (
                    <Glass
                      variant="clear"
                      style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}
                    >
                      {heroDrama.year}
                    </Glass>
                  )}
                </div>

                <div>
                  <div className="hero-kr">{heroDrama.original_name}</div>
                  <h1 className="hero-title">{heroDrama.name}</h1>
                </div>

                <p className="hero-overview">{heroDrama.overview}</p>

                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 4 }}>
                  <Button
                    variant="filled"
                    size="md"
                    icon={<Info size={16} />}
                    onClick={() => setSelectedDrama(heroDrama)}
                  >
                    Details & Platforms
                  </Button>
                  <Button
                    variant="glass"
                    size="md"
                    icon={
                      <Bookmark
                        size={16}
                        fill={savedIds.has(heroDrama.id) ? "currentColor" : "none"}
                      />
                    }
                    onClick={() => toggleSave(heroDrama)}
                  >
                    {savedIds.has(heroDrama.id) ? "Saved" : "Save"}
                  </Button>
                </div>
              </div>
            </section>
          )}

          {/* Platform & Genre Filter Bars (Discover tab) */}
          {tab === "discover" && (
            <section style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 18 }}>
              <div className="h-scroll">
                {PLATFORM_TABS.map((p) => {
                  const active = filters.provider === p.value;
                  return (
                    <Button
                      key={p.value}
                      size="md"
                      variant={active ? "filled" : "glass"}
                      style={{ flexShrink: 0 }}
                      onClick={() => updateFilters({ provider: p.value, page: 1 })}
                    >
                      {p.label}
                    </Button>
                  );
                })}
              </div>

              <div className="h-scroll">
                <button
                  type="button"
                  className={`chip-btn ${filters.genre === "" ? "active" : ""}`}
                  onClick={() => updateFilters({ genre: "", page: 1 })}
                >
                  All Genres
                </button>
                {genres.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`chip-btn ${filters.genre === String(g.id) ? "active" : ""}`}
                    onClick={() =>
                      updateFilters({
                        genre: filters.genre === String(g.id) ? "" : String(g.id),
                        page: 1,
                      })
                    }
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Section Heading */}
          {tab === "settings" ? (
            <section style={{ maxWidth: 520, marginTop: 8 }}>
              <h2 style={{ margin: "0 0 14px", fontSize: 19, fontWeight: 700, letterSpacing: "-0.02em" }}>
                Preferences
              </h2>
              <Glass
                variant="regular"
                style={{
                  borderRadius: 22,
                  padding: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                }}
              >
                <div className="filter-group">
                  <span className="filter-label">Default Watch Region</span>
                  <p style={{ margin: 0, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.45 }}>
                    Controls which country&apos;s Netflix, Prime Video, and Disney+ catalog availability is shown.
                  </p>
                  <GlassSelect
                    value={filters.region}
                    onValueChange={(region) => updateFilters({ region, page: 1 })}
                    items={[
                      { value: "US", label: "United States (US)" },
                      { value: "IN", label: "India (IN)" },
                      { value: "KR", label: "South Korea (KR)" },
                      { value: "GB", label: "United Kingdom (GB)" },
                      { value: "CA", label: "Canada (CA)" },
                      { value: "JP", label: "Japan (JP)" },
                    ]}
                  />
                </div>

                <Button
                  variant="glass"
                  size="lg"
                  icon={<Trash2 size={15} />}
                  onClick={() => {
                    clearClientCache();
                    setCacheNotice("Local response cache cleared.");
                  }}
                >
                  Clear Local Cache
                </Button>

                {cacheNotice && (
                  <div style={{ fontSize: 12, color: "#34d399" }}>{cacheNotice}</div>
                )}
              </Glass>
            </section>
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  marginBottom: 14,
                  gap: 10,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 19, fontWeight: 700, letterSpacing: "-0.02em" }}>
                  {tab === "trending"
                    ? "Trending in Korea & Worldwide"
                    : tab === "saved"
                    ? `Saved Watchlist (${savedList.length})`
                    : filters.query
                    ? `Results for "${filters.query}"`
                    : "Explore K-Dramas"}
                </h2>
                {tab === "discover" && totalResults > 0 && !loading && (
                  <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                    {totalResults.toLocaleString()} titles
                  </span>
                )}
              </div>

              {/* Error State */}
              {error && (
                <Glass
                  variant="regular"
                  style={{
                    padding: 16,
                    borderRadius: 16,
                    marginBottom: 16,
                    color: "#fb7185",
                    fontSize: 14,
                  }}
                >
                  {error}
                </Glass>
              )}

              {/* Grid / Loading / Empty */}
              {loading && tab === "discover" ? (
                <div className="drama-grid">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      <div className="poster-frame skeleton" />
                      <div className="skeleton" style={{ height: 14, width: "78%", borderRadius: 6 }} />
                      <div className="skeleton" style={{ height: 11, width: "45%", borderRadius: 6 }} />
                    </div>
                  ))}
                </div>
              ) : displayedList.length === 0 ? (
                <Glass
                  variant="regular"
                  style={{
                    borderRadius: 22,
                    padding: "36px 20px",
                    textAlign: "center",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 17, fontWeight: 700 }}>
                    {tab === "saved" ? "No saved K-dramas yet" : "No dramas match these filters"}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--text-muted)", maxWidth: 340 }}>
                    {tab === "saved"
                      ? "Tap the bookmark icon on any poster to build your personal watchlist."
                      : "Try clearing a filter, switching Watch Region, or searching another title."}
                  </div>
                  {tab === "discover" && (
                    <Button variant="filled" size="md" onClick={resetFilters}>
                      Reset Filters
                    </Button>
                  )}
                </Glass>
              ) : (
                <>
                  <div className="drama-grid">
                    {displayedList.map((drama) => (
                      <DramaCard
                        key={drama.id}
                        drama={drama}
                        saved={savedIds.has(drama.id)}
                        onToggleSave={toggleSave}
                        onSelect={setSelectedDrama}
                      />
                    ))}
                  </div>

                  {tab === "discover" && filters.page < totalPages && (
                    <div style={{ display: "flex", justifyContent: "center", marginTop: 26 }}>
                      <Button
                        variant="glass"
                        size="lg"
                        loading={loadingMore}
                        onClick={() => updateFilters({ page: filters.page + 1 })}
                      >
                        {loadingMore ? "Loading..." : "Load More K-Dramas"}
                      </Button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile-Only Centered Floating Bottom TabBar */}
      <nav className="bottom-dock" aria-label="Mobile navigation">
        <TabBar
          value={tab}
          onValueChange={(next) => {
            setTab(next);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          items={[
            { value: "discover", label: "Discover", icon: <Compass size={18} /> },
            { value: "trending", label: "Trending", icon: <Flame size={18} /> },
            { value: "saved", label: "Saved", icon: <Bookmark size={18} /> },
            { value: "settings", label: "Settings", icon: <Settings size={18} /> },
          ]}
        />
      </nav>

      {/* Filters Bottom Sheet */}
      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        filters={filters}
        genres={genres}
        onChange={updateFilters}
        onReset={resetFilters}
      />

      {/* Drama Detail Sheet */}
      <DramaDetailSheet
        drama={selectedDrama}
        region={filters.region}
        saved={selectedDrama ? savedIds.has(selectedDrama.id) : false}
        onClose={() => setSelectedDrama(null)}
        onToggleSave={toggleSave}
        onSelectDrama={(next) => setSelectedDrama(next)}
      />

      {/* Preferences Modal */}
      <SettingsModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        region={filters.region}
        onRegionChange={(region) => updateFilters({ region, page: 1 })}
      />
    </>
  );
}

export default App;
