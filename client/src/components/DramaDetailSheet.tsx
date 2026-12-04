import { useEffect, useState } from "react";
import { Bookmark, ExternalLink, Play, Star, Tv } from "lucide-react";
import { Button, Glass, Sheet, Spinner } from "glisse";
import { fetchDramaDetail } from "../api";
import type { CatalogId, DramaDetail, DramaSummary } from "../types";

interface DramaDetailSheetProps {
  drama: DramaSummary | null;
  catalog: CatalogId;
  region: string;
  language: string;
  saved: boolean;
  onClose: () => void;
  onToggleSave: (drama: DramaSummary) => void;
  onSelectDrama: (drama: DramaSummary) => void;
}

export function DramaDetailSheet({
  drama,
  catalog,
  region,
  language,
  saved,
  onClose,
  onToggleSave,
  onSelectDrama,
}: DramaDetailSheetProps) {
  const [detail, setDetail] = useState<DramaDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!drama) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchDramaDetail(drama.id, region, drama.media_type || "tv", language, catalog)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [drama?.id, drama?.media_type, catalog, region, language]);

  const active = detail || drama;
  const providers = detail?.watch_providers?.flatrate?.length
    ? detail.watch_providers.flatrate
    : detail?.watch_providers?.free || [];

  return (
    <Sheet
      open={Boolean(drama)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      handle
      closeButton
      title={active ? active.name : "Details"}
      action={
        active ? (
          <Button
            variant={saved ? "filled" : "glass"}
            tint={saved ? "#e93922" : undefined}
            size="sm"
            icon={<Bookmark size={14} fill={saved ? "currentColor" : "none"} />}
            onClick={() => onToggleSave(active)}
          >
            {saved ? "Saved" : "Save"}
          </Button>
        ) : null
      }
    >
      {active && (
        <div className="sheet-stack">
          <div
            style={{
              position: "relative",
              borderRadius: 18,
              overflow: "hidden",
              minHeight: 190,
              display: "flex",
              alignItems: "flex-end",
              background: "linear-gradient(145deg, rgba(255,45,85,0.25) 0%, #121520 65%, #090b10 100%)",
              border: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            {(active.backdrop_url || active.poster_url) && (
              <img
                src={active.backdrop_url || active.poster_url || ""}
                alt={active.name}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  objectPosition: "center 25%",
                }}
              />
            )}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(6,7,10,0.12) 0%, rgba(6,7,10,0.72) 60%, rgba(6,7,10,0.96) 100%)",
              }}
            />
            <div style={{ position: "relative", zIndex: 2, padding: 16, width: "100%" }}>
              <div style={{ fontSize: 13, color: "rgba(255,255,255,0.72)", fontWeight: 500 }}>
                {active.original_name}
              </div>
              <h2
                style={{
                  margin: "2px 0 10px",
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: "-0.02em",
                  lineHeight: 1.15,
                }}
              >
                {active.name}
              </h2>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                {active.vote_average > 0 && (
                  <Glass variant="clear" style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Star size={12} fill="#fbbf24" color="#fbbf24" />
                    {active.vote_average.toFixed(1)}
                  </Glass>
                )}
                {active.year && (
                  <Glass variant="clear" style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                    {active.year}
                  </Glass>
                )}
                {detail?.media_type === "movie" && detail.runtime > 0 ? (
                  <Glass variant="clear" style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                    {detail.runtime} min
                  </Glass>
                ) : detail?.number_of_episodes ? (
                  <Glass variant="clear" style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                    {detail.number_of_seasons}S · {detail.number_of_episodes} Ep
                  </Glass>
                ) : null}
                {detail?.status && (
                  <Glass variant="clear" style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                    {detail.status}
                  </Glass>
                )}
              </div>
            </div>
          </div>

          {detail?.trailer_key && (
            <a
              href={`https://www.youtube.com/watch?v=${detail.trailer_key}`}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: "none", alignSelf: "flex-start" }}
            >
              <Button variant="filled" tint="#e93922" size="md" icon={<Play size={14} fill="currentColor" />}>
                Watch Official Trailer
              </Button>
            </a>
          )}

          {active.genres.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {active.genres.map((g) => (
                <span
                  key={g}
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    padding: "5px 11px",
                    borderRadius: 999,
                    background: "rgba(255,255,255,0.07)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    color: "rgba(255,255,255,0.85)",
                  }}
                >
                  {g}
                </span>
              ))}
            </div>
          )}

          <div className="filter-group">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span className="filter-label">Where to Watch ({region})</span>
              {detail?.watch_providers?.link && (
                <a
                  href={detail.watch_providers.link}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    fontSize: 12,
                    color: "#38bdf8",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    textDecoration: "none",
                    fontWeight: 600,
                  }}
                >
                  JustWatch <ExternalLink size={12} />
                </a>
              )}
            </div>

            {loading && !detail ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--text-muted)", fontSize: 13 }}>
                <Spinner size="sm" /> Checking platforms...
              </div>
            ) : providers.length > 0 ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {providers.map((p) => (
                  <Glass key={p.provider_id} variant="regular" className="provider-pill">
                    {p.logo_url ? (
                      <img src={p.logo_url} alt={p.provider_name} className="provider-logo" />
                    ) : (
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          background: "rgba(255,255,255,0.12)",
                          display: "grid",
                          placeItems: "center",
                        }}
                      >
                        <Tv size={13} />
                      </span>
                    )}
                    <span>{p.provider_name}</span>
                  </Glass>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: 13, color: "var(--text-muted)" }}>
                No streaming info listed for {region}. Try switching Watch Region in Filters or Preferences.
              </div>
            )}
          </div>

          <div className="filter-group">
            <span className="filter-label">Audio &amp; Dubs</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <Glass
                variant="regular"
                style={{ padding: "6px 12px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}
              >
                Original:{" "}
                {detail?.spoken_languages && detail.spoken_languages.length > 0
                  ? detail.spoken_languages.join(", ")
                  : active.original_language?.toUpperCase() || "Korean"}
              </Glass>
              <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                Dubbed tracks (e.g. Hindi/English) are listed per platform on JustWatch.
              </span>
            </div>
          </div>

          <div className="filter-group">
            <span className="filter-label">Synopsis</span>
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--text-secondary)" }}>
              {active.overview}
            </p>
          </div>

          {detail?.cast && detail.cast.length > 0 && (
            <div className="filter-group">
              <span className="filter-label">Cast</span>
              <div className="h-scroll">
                {detail.cast.map((c) => (
                  <div key={c.id} className="cast-card">
                    {c.profile_url ? (
                      <img src={c.profile_url} alt={c.name} className="cast-avatar" loading="lazy" />
                    ) : (
                      <div
                        className="cast-avatar"
                        style={{
                          display: "grid",
                          placeItems: "center",
                          fontSize: 18,
                          fontWeight: 700,
                          color: "rgba(255,255,255,0.4)",
                        }}
                      >
                        {c.name.slice(0, 1)}
                      </div>
                    )}
                    <div style={{ fontSize: 12, fontWeight: 600, lineHeight: 1.2 }}>{c.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text-muted)", lineHeight: 1.2 }}>
                      {c.character}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {detail?.recommendations && detail.recommendations.length > 0 && (
            <div className="filter-group">
              <span className="filter-label">More Like This</span>
              <div className="h-scroll">
                {detail.recommendations.map((rec) => (
                  <div
                    key={rec.id}
                    onClick={() => onSelectDrama(rec)}
                    style={{
                      width: 108,
                      flexShrink: 0,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: 6,
                    }}
                  >
                    <div
                      style={{
                        width: 108,
                        aspectRatio: "2/3",
                        borderRadius: 12,
                        overflow: "hidden",
                        background: "#131724",
                        border: "1px solid rgba(255,255,255,0.08)",
                      }}
                    >
                      {rec.poster_url ? (
                        <img
                          src={rec.poster_url}
                          alt={rec.name}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                          loading="lazy"
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            padding: 8,
                            display: "flex",
                            alignItems: "flex-end",
                            fontSize: 12,
                            fontWeight: 700,
                          }}
                        >
                          {rec.name}
                        </div>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {rec.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  );
}
