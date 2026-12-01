import { Bookmark, Star } from "lucide-react";
import { Glass } from "glisse";
import type { DramaSummary } from "../types";

interface DramaCardProps {
  drama: DramaSummary;
  saved: boolean;
  onToggleSave: (drama: DramaSummary) => void;
  onSelect: (drama: DramaSummary) => void;
}

export function DramaCard({ drama, saved, onToggleSave, onSelect }: DramaCardProps) {
  return (
    <article
      className="poster-card"
      onClick={() => onSelect(drama)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(drama);
        }
      }}
      aria-label={`View details for ${drama.name}`}
    >
      <div className="poster-frame">
        {drama.poster_url ? (
          <img
            src={drama.poster_url}
            alt={drama.name}
            className="poster-img"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div
            className="poster-fallback"
            style={{
              background: "linear-gradient(155deg, rgba(255,45,85,0.22) 0%, #121520 62%, #08090e 100%)",
            }}
          >
            <div style={{ marginTop: 36 }}>
              <span
                style={{
                  fontSize: 11,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: "rgba(255,255,255,0.6)",
                  fontWeight: 600,
                }}
              >
                {drama.genres[0] || "K-Drama"}
              </span>
            </div>
            <div>
              <div
                style={{
                  fontSize: 13,
                  color: "rgba(255,255,255,0.68)",
                  marginBottom: 4,
                  fontWeight: 500,
                }}
              >
                {drama.original_name}
              </div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 800,
                  lineHeight: 1.15,
                  letterSpacing: "-0.02em",
                  color: "#fff",
                }}
              >
                {drama.name}
              </div>
            </div>
          </div>
        )}

        <div className="poster-overlay-top">
          {drama.vote_average > 0 ? (
            <Glass variant="clear" className="rating-pill">
              <Star size={11} fill="#fbbf24" color="#fbbf24" />
              <span>{drama.vote_average.toFixed(1)}</span>
            </Glass>
          ) : (
            <span />
          )}

          <button
            type="button"
            aria-label={saved ? `Remove ${drama.name} from saved` : `Save ${drama.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSave(drama);
            }}
            style={{
              width: 30,
              height: 30,
              borderRadius: "999px",
              border: "1px solid rgba(255,255,255,0.18)",
              background: saved ? "rgba(255, 45, 85, 0.88)" : "rgba(10, 12, 18, 0.56)",
              backdropFilter: "blur(12px)",
              WebkitBackdropFilter: "blur(12px)",
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              color: "#fff",
            }}
          >
            <Bookmark size={14} fill={saved ? "#fff" : "none"} />
          </button>
        </div>
      </div>

      <div className="poster-meta">
        <div className="poster-title">{drama.name}</div>
        <div className="poster-sub">
          <span>{drama.year || "TBA"}</span>
          {drama.genres[0] && (
            <>
              <span>·</span>
              <span>{drama.genres[0]}</span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
