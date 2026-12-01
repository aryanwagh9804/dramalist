const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const express = require("express");
const cors = require("cors");
const compression = require("compression");

const app = express();
const PORT = process.env.PORT || 5000;
const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p";

app.use(compression());
app.use(cors());
app.use(express.json());

const cache = new Map();
const MAX_CACHE_SIZE = 600;

function getCache(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCache(key, data, ttlMs = 15 * 60 * 1000) {
  if (cache.size >= MAX_CACHE_SIZE) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

function getTmdbKey() {
  return (process.env.TMDB_API_KEY || "").trim();
}

async function tmdbFetch(endpoint, params = {}, ttlMs = 15 * 60 * 1000) {
  const apiKey = getTmdbKey();
  if (!apiKey) {
    throw new Error("TMDB_API_KEY is missing in server/.env");
  }

  const searchParams = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      searchParams.set(k, String(v));
    }
  }

  const isBearer = apiKey.startsWith("eyJ");
  if (!isBearer) {
    searchParams.set("api_key", apiKey);
  }

  const url = `${TMDB_BASE}${endpoint}?${searchParams.toString()}`;
  const cacheKey = `tmdb:${url}`;
  const cached = getCache(cacheKey);
  if (cached) return { data: cached, cached: true };

  const headers = { Accept: "application/json" };
  if (isBearer) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await fetch(url, { headers });
  if (!response.ok) {
    const errText = await response.text();
    const err = new Error(`TMDB error ${response.status}: ${errText}`);
    err.status = response.status;
    throw err;
  }

  const data = await response.json();
  setCache(cacheKey, data, ttlMs);
  return { data, cached: false };
}

function normalizeDrama(item, genreMap = {}) {
  const posterUrl = item.poster_path ? `${TMDB_IMG}/w342${item.poster_path}` : null;
  const backdropUrl = item.backdrop_path ? `${TMDB_IMG}/w1280${item.backdrop_path}` : null;
  const genres = item.genres
    ? item.genres.map((g) => g.name)
    : (item.genre_ids || []).map((id) => genreMap[id]).filter(Boolean);

  return {
    id: item.id,
    name: item.name,
    original_name: item.original_name || item.name,
    overview: item.overview || "No synopsis available yet.",
    poster_url: posterUrl,
    backdrop_url: backdropUrl,
    first_air_date: item.first_air_date || "",
    year: item.first_air_date ? item.first_air_date.slice(0, 4) : "",
    vote_average: Number((item.vote_average || 0).toFixed(1)),
    vote_count: item.vote_count || 0,
    popularity: item.popularity || 0,
    genre_ids: item.genre_ids || (item.genres ? item.genres.map((g) => g.id) : []),
    genres,
    origin_country: item.origin_country || ["KR"],
    original_language: item.original_language || "ko",
  };
}

async function getGenresAndMap() {
  const { data } = await tmdbFetch("/genre/tv/list", { language: "en-US" }, 24 * 60 * 60 * 1000);
  const rawGenres = data.genres || [];
  const hasHorror = rawGenres.some((g) => g.id === 315058 || g.name.toLowerCase() === "horror");
  const genres = hasHorror
    ? rawGenres
    : [...rawGenres, { id: 315058, name: "Horror" }].sort((a, b) => a.name.localeCompare(b.name));
  const map = {};
  for (const g of genres) {
    map[g.id] = g.name;
  }
  return { genres, map };
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, cacheEntries: cache.size });
});

// Single-request bootstrap for instant initial paint
app.get("/api/bootstrap", async (req, res) => {
  const region = req.query.region || "US";
  try {
    const [{ genres, map }, trendingRes, discoverRes] = await Promise.all([
      getGenresAndMap(),
      tmdbFetch(
        "/discover/tv",
        {
          with_origin_country: "KR",
          without_genres: "10764,10767,10763",
          sort_by: "popularity.desc",
          watch_region: region,
          "vote_count.gte": 10,
          page: 1,
        },
        15 * 60 * 1000
      ),
      tmdbFetch(
        "/discover/tv",
        {
          with_origin_country: "KR",
          without_genres: "10764,10767,10763",
          language: "en-US",
          sort_by: "popularity.desc",
          page: 1,
          watch_region: region,
        },
        15 * 60 * 1000
      ),
    ]);

    res.set("Cache-Control", "public, max-age=180");
    res.json({
      genres,
      trending: (trendingRes.data.results || []).slice(0, 12).map((d) => normalizeDrama(d, map)),
      discover: {
        page: discoverRes.data.page || 1,
        total_pages: Math.min(discoverRes.data.total_pages || 1, 500),
        total_results: discoverRes.data.total_results || 0,
        results: (discoverRes.data.results || []).map((d) => normalizeDrama(d, map)),
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/genres", async (req, res) => {
  try {
    const { genres } = await getGenresAndMap();
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ genres });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/dramas/trending", async (req, res) => {
  const region = req.query.region || "US";
  try {
    const { map } = await getGenresAndMap();
    const { data, cached } = await tmdbFetch(
      "/discover/tv",
      {
        with_origin_country: "KR",
        without_genres: "10764,10767,10763",
        sort_by: "popularity.desc",
        watch_region: region,
        "vote_count.gte": 10,
        page: 1,
      },
      15 * 60 * 1000
    );

    res.set("X-Cache", cached ? "HIT" : "MISS");
    res.set("Cache-Control", "public, max-age=300");
    res.json({
      results: (data.results || []).slice(0, 12).map((d) => normalizeDrama(d, map)),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/dramas", async (req, res) => {
  const {
    query = "",
    genre = "",
    provider = "",
    region = "US",
    sort_by = "popularity.desc",
    year = "",
    min_rating = "0",
    status = "all",
    page = "1",
  } = req.query;

  try {
    const { map } = await getGenresAndMap();

    if (query.trim()) {
      const { data, cached } = await tmdbFetch("/search/tv", {
        query: query.trim(),
        language: "en-US",
        page,
      });

      let filtered = (data.results || []).filter(
        (d) =>
          (d.origin_country && d.origin_country.includes("KR")) ||
          d.original_language === "ko"
      );

      if (genre) {
        const gIds = genre.split(",").map(Number);
        filtered = filtered.filter((d) => gIds.some((id) => (d.genre_ids || []).includes(id)));
      }
      if (Number(min_rating) > 0) {
        filtered = filtered.filter((d) => (d.vote_average || 0) >= Number(min_rating));
      }

      res.set("X-Cache", cached ? "HIT" : "MISS");
      return res.json({
        page: data.page || 1,
        total_pages: data.total_pages || 1,
        total_results: filtered.length,
        results: filtered.map((d) => normalizeDrama(d, map)),
      });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const effectiveSort = sort_by === "upcoming" ? "popularity.desc" : sort_by;

    const discoverParams = {
      with_origin_country: "KR",
      language: "en-US",
      sort_by: effectiveSort,
      page,
      watch_region: region,
    };

    if (genre) {
      if (String(genre) === "315058") {
        discoverParams.with_keywords = "315058|313454";
        discoverParams.without_genres = "10764,10767,10763";
      } else {
        discoverParams.with_genres = genre;
        if (!["10764", "10767", "10763"].includes(String(genre))) {
          discoverParams.without_genres = "10764,10767,10763";
        }
      }
    } else {
      discoverParams.without_genres = "10764,10767,10763";
    }

    if (provider && provider !== "all") {
      discoverParams.with_watch_providers = provider;
      discoverParams.with_watch_monetization_types = "flatrate|free|ads";
    }

    if (sort_by === "upcoming") {
      discoverParams["first_air_date.gte"] = tomorrowStr;
    } else if (sort_by === "first_air_date.desc" && !year) {
      discoverParams["first_air_date.lte"] = todayStr;
    }

    if (year) {
      if (year === "2020s") {
        discoverParams["first_air_date.gte"] = "2020-01-01";
      } else if (year === "2010s") {
        discoverParams["first_air_date.gte"] = "2010-01-01";
        discoverParams["first_air_date.lte"] = "2019-12-31";
      } else if (/^\d{4}$/.test(year)) {
        discoverParams.first_air_date_year = year;
      }
    }

    if (Number(min_rating) > 0) {
      discoverParams["vote_average.gte"] = min_rating;
      discoverParams["vote_count.gte"] = 15;
    } else if (sort_by === "vote_average.desc") {
      discoverParams["vote_count.gte"] = 50;
    }

    if (status === "returning") discoverParams.with_status = "0";
    else if (status === "ended") discoverParams.with_status = "3";

    const { data, cached } = await tmdbFetch("/discover/tv", discoverParams);
    res.set("X-Cache", cached ? "HIT" : "MISS");
    res.set("Cache-Control", "public, max-age=180");

    res.json({
      page: data.page || 1,
      total_pages: Math.min(data.total_pages || 1, 500),
      total_results: data.total_results || 0,
      results: (data.results || []).map((d) => normalizeDrama(d, map)),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/dramas/:id", async (req, res) => {
  const { id } = req.params;
  const region = req.query.region || "US";

  try {
    const { data, cached } = await tmdbFetch(
      `/tv/${id}`,
      {
        language: "en-US",
        append_to_response: "credits,watch/providers,recommendations",
      },
      30 * 60 * 1000
    );

    const wpRoot = data["watch/providers"]?.results || {};
    const wpRegion = wpRoot[region] || wpRoot.US || wpRoot.KR || {};
    const formatProviders = (list = []) =>
      list.map((p) => ({
        provider_id: p.provider_id,
        provider_name: p.provider_name,
        logo_url: p.logo_path ? `${TMDB_IMG}/w92${p.logo_path}` : null,
      }));

    res.set("X-Cache", cached ? "HIT" : "MISS");
    res.set("Cache-Control", "public, max-age=600");

    res.json({
      ...normalizeDrama(data),
      tagline: data.tagline || "",
      number_of_seasons: data.number_of_seasons || 1,
      number_of_episodes: data.number_of_episodes || 0,
      episode_run_time: data.episode_run_time || [],
      status: data.status || "Unknown",
      networks: (data.networks || []).map((n) => ({
        id: n.id,
        name: n.name,
        logo_url: n.logo_path ? `${TMDB_IMG}/w92${n.logo_path}` : null,
      })),
      cast: (data.credits?.cast || []).slice(0, 12).map((c) => ({
        id: c.id,
        name: c.name,
        character: c.character,
        profile_url: c.profile_path ? `${TMDB_IMG}/w185${c.profile_path}` : null,
      })),
      watch_providers: {
        flatrate: formatProviders(wpRegion.flatrate),
        free: formatProviders(wpRegion.free),
        ads: formatProviders(wpRegion.ads),
        link: wpRegion.link || null,
      },
      recommendations: (data.recommendations?.results || [])
        .filter(
          (r) =>
            (r.origin_country && r.origin_country.includes("KR")) ||
            r.original_language === "ko"
        )
        .slice(0, 8)
        .map((r) => normalizeDrama(r)),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// Pre-warm cache on startup for light-speed initial loads
async function warmCache() {
  try {
    await Promise.all([
      getGenresAndMap(),
      tmdbFetch("/discover/tv", {
        with_origin_country: "KR",
        without_genres: "10764,10767,10763",
        sort_by: "popularity.desc",
        watch_region: "US",
        "vote_count.gte": 10,
        page: 1,
      }),
      tmdbFetch("/discover/tv", {
        with_origin_country: "KR",
        without_genres: "10764,10767,10763",
        language: "en-US",
        sort_by: "popularity.desc",
        page: 1,
        watch_region: "US",
      }),
      tmdbFetch("/discover/tv", {
        with_origin_country: "KR",
        without_genres: "10764,10767,10763",
        language: "en-US",
        sort_by: "popularity.desc",
        page: 1,
        watch_region: "US",
        with_watch_providers: "8",
        with_watch_monetization_types: "flatrate|free|ads",
      }),
      tmdbFetch("/discover/tv", {
        with_origin_country: "KR",
        without_genres: "10764,10767,10763",
        language: "en-US",
        sort_by: "popularity.desc",
        page: 1,
        watch_region: "US",
        with_watch_providers: "9|119",
        with_watch_monetization_types: "flatrate|free|ads",
      }),
    ]);
    console.log("TMDB cache pre-warmed.");
  } catch (err) {
    console.error("Cache pre-warm failed:", err.message);
  }
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`K-Drama API server running on http://localhost:${PORT}`);
    warmCache();
  });
}

module.exports = app;
