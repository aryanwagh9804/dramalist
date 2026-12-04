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
const MAX_CACHE_SIZE = 800;

const CATALOGS = {
  kdrama: {
    mediaType: "tv",
    originCountry: "KR",
    withoutGenres: "10764,10767,10763",
    horrorKeyword: "315058|313454",
  },
  kmovie: {
    mediaType: "movie",
    originCountry: "KR",
    withoutGenres: "99",
    horrorKeyword: null,
  },
  jdrama: {
    mediaType: "tv",
    originCountry: "JP",
    withoutGenres: "10764,10767,10763,16",
    horrorKeyword: "315058|325319",
  },
  jmovie: {
    mediaType: "movie",
    originCountry: "JP",
    withoutGenres: "99",
    horrorKeyword: null,
  },
  anime: {
    mediaType: "tv",
    originCountry: "JP",
    withGenres: "16",
    withoutGenres: "10764,10767,10763",
    horrorKeyword: "315058",
  },
  cdrama: {
    mediaType: "tv",
    originCountry: "CN",
    withoutGenres: "10764,10767,10763",
    horrorKeyword: "315058",
  },
  international: {
    mediaType: "tv",
    originCountry: "",
    withoutGenres: "10764,10767,10763",
    horrorKeyword: "315058",
  },
  intl_movies: {
    mediaType: "movie",
    originCountry: "",
    withoutGenres: "",
    horrorKeyword: null,
  },
};

function getCatalogConfig(catalog = "kdrama") {
  return CATALOGS[catalog] || CATALOGS.kdrama;
}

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

function normalizeItem(item, genreMap = {}, mediaType = "tv") {
  const posterUrl = item.poster_path ? `${TMDB_IMG}/w342${item.poster_path}` : null;
  const backdropUrl = item.backdrop_path ? `${TMDB_IMG}/w1280${item.backdrop_path}` : null;
  const genres = item.genres
    ? item.genres.map((g) => g.name)
    : (item.genre_ids || []).map((id) => genreMap[id]).filter(Boolean);

  const date = item.first_air_date || item.release_date || "";

  return {
    id: item.id,
    media_type: item.media_type || mediaType,
    name: item.name || item.title || "Untitled",
    original_name: item.original_name || item.original_title || item.name || item.title || "",
    overview: item.overview || "No synopsis available yet.",
    poster_url: posterUrl,
    backdrop_url: backdropUrl,
    first_air_date: date,
    year: date ? date.slice(0, 4) : "",
    vote_average: Number((item.vote_average || 0).toFixed(1)),
    vote_count: item.vote_count || 0,
    popularity: item.popularity || 0,
    genre_ids: item.genre_ids || (item.genres ? item.genres.map((g) => g.id) : []),
    genres,
    origin_country: item.origin_country || [],
    original_language: item.original_language || "",
  };
}

async function getGenresAndMap(mediaType = "tv", language = "en-US") {
  const { data } = await tmdbFetch(`/genre/${mediaType}/list`, { language }, 24 * 60 * 60 * 1000);
  let rawGenres = data.genres || [];

  // Fill any untranslated (null) genre names from English fallback
  if (language !== "en-US" && rawGenres.some((g) => !g.name)) {
    const enData = await tmdbFetch(`/genre/${mediaType}/list`, { language: "en-US" }, 24 * 60 * 60 * 1000);
    const enMap = Object.fromEntries((enData.data.genres || []).map((g) => [g.id, g.name]));
    rawGenres = rawGenres.map((g) => ({ ...g, name: g.name || enMap[g.id] || String(g.id) }));
  }

  let genres = rawGenres;

  if (mediaType === "tv") {
    const hasHorror = rawGenres.some(
      (g) => g.id === 315058 || (g.name || "").toLowerCase() === "horror"
    );
    genres = hasHorror
      ? rawGenres
      : [...rawGenres, { id: 315058, name: "Horror" }].sort((a, b) =>
          (a.name || "").localeCompare(b.name || "")
        );
  }

  const map = {};
  for (const g of genres) {
    map[g.id] = g.name;
  }
  return { genres, map };
}

function buildDiscoverParams({
  cfg,
  region,
  language,
  sort_by,
  page,
  genre,
  provider,
  year,
  min_rating,
  status,
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const dateField = cfg.mediaType === "movie" ? "primary_release_date" : "first_air_date";

  let effectiveSort = sort_by || "popularity.desc";
  if (effectiveSort === "upcoming") {
    effectiveSort = "popularity.desc";
  } else if (cfg.mediaType === "movie" && effectiveSort.startsWith("first_air_date")) {
    effectiveSort = effectiveSort.replace("first_air_date", "primary_release_date");
  }

  const params = {
    language,
    sort_by: effectiveSort,
    page,
    watch_region: region,
  };

  if (cfg.originCountry) {
    params.with_origin_country = cfg.originCountry;
  }

  if (genre) {
    if (String(genre) === "315058" && cfg.mediaType === "tv") {
      params.with_keywords = cfg.horrorKeyword || "315058";
      if (cfg.withGenres) params.with_genres = cfg.withGenres;
      if (cfg.withoutGenres) params.without_genres = cfg.withoutGenres;
    } else {
      params.with_genres = cfg.withGenres ? `${cfg.withGenres},${genre}` : genre;
      if (cfg.withoutGenres && !["10764", "10767", "10763", "16", "99"].includes(String(genre))) {
        params.without_genres = cfg.withoutGenres;
      }
    }
  } else {
    if (cfg.withGenres) params.with_genres = cfg.withGenres;
    if (cfg.withoutGenres) params.without_genres = cfg.withoutGenres;
  }

  if (provider && provider !== "all") {
    params.with_watch_providers = provider;
    params.with_watch_monetization_types = "flatrate|free|ads";
  }

  if (sort_by === "upcoming") {
    params[`${dateField}.gte`] = tomorrowStr;
  } else if (sort_by === "first_air_date.desc" && !year) {
    params[`${dateField}.lte`] = todayStr;
  }

  if (year) {
    if (year === "2020s") {
      params[`${dateField}.gte`] = "2020-01-01";
    } else if (year === "2010s") {
      params[`${dateField}.gte`] = "2010-01-01";
      params[`${dateField}.lte`] = "2019-12-31";
    } else if (/^\d{4}$/.test(year)) {
      if (cfg.mediaType === "movie") {
        params.primary_release_year = year;
      } else {
        params.first_air_date_year = year;
      }
    }
  }

  if (Number(min_rating) > 0) {
    params["vote_average.gte"] = min_rating;
    params["vote_count.gte"] = 15;
  } else if (sort_by === "vote_average.desc") {
    params["vote_count.gte"] = 50;
  }

  if (cfg.mediaType === "tv") {
    if (status === "returning") params.with_status = "0";
    else if (status === "ended") params.with_status = "3";
  }

  return params;
}

app.get("/api/health", (req, res) => {
  res.json({ ok: true, cacheEntries: cache.size });
});

app.get("/api/bootstrap", async (req, res) => {
  const region = req.query.region || "US";
  const catalog = req.query.catalog || "kdrama";
  const language = req.query.language || "en-US";
  const cfg = getCatalogConfig(catalog);

  try {
    const trendingParams = {
      language,
      sort_by: "popularity.desc",
      watch_region: region,
      "vote_count.gte": 10,
      page: 1,
    };
    if (cfg.originCountry) trendingParams.with_origin_country = cfg.originCountry;
    if (cfg.withGenres) trendingParams.with_genres = cfg.withGenres;
    if (cfg.withoutGenres) trendingParams.without_genres = cfg.withoutGenres;

    const discoverParams = buildDiscoverParams({
      cfg,
      region,
      language,
      sort_by: "popularity.desc",
      page: 1,
      genre: "",
      provider: "all",
      year: "",
      min_rating: "0",
      status: "all",
    });

    const [{ genres, map }, trendingRes, discoverRes] = await Promise.all([
      getGenresAndMap(cfg.mediaType, language),
      tmdbFetch(`/discover/${cfg.mediaType}`, trendingParams, 15 * 60 * 1000),
      tmdbFetch(`/discover/${cfg.mediaType}`, discoverParams, 15 * 60 * 1000),
    ]);

    res.set("Cache-Control", "public, max-age=180");
    res.json({
      genres,
      trending: (trendingRes.data.results || [])
        .slice(0, 12)
        .map((d) => normalizeItem(d, map, cfg.mediaType)),
      discover: {
        page: discoverRes.data.page || 1,
        total_pages: Math.min(discoverRes.data.total_pages || 1, 500),
        total_results: discoverRes.data.total_results || 0,
        results: (discoverRes.data.results || []).map((d) => normalizeItem(d, map, cfg.mediaType)),
      },
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/genres", async (req, res) => {
  const catalog = req.query.catalog || "kdrama";
  const language = req.query.language || "en-US";
  const cfg = getCatalogConfig(catalog);
  try {
    const { genres } = await getGenresAndMap(cfg.mediaType, language);
    res.set("Cache-Control", "public, max-age=3600");
    res.json({ genres });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/dramas/trending", async (req, res) => {
  const region = req.query.region || "US";
  const catalog = req.query.catalog || "kdrama";
  const language = req.query.language || "en-US";
  const cfg = getCatalogConfig(catalog);

  try {
    const { map } = await getGenresAndMap(cfg.mediaType, language);
    const params = {
      language,
      sort_by: "popularity.desc",
      watch_region: region,
      "vote_count.gte": 10,
      page: 1,
    };
    if (cfg.originCountry) params.with_origin_country = cfg.originCountry;
    if (cfg.withGenres) params.with_genres = cfg.withGenres;
    if (cfg.withoutGenres) params.without_genres = cfg.withoutGenres;

    const { data, cached } = await tmdbFetch(`/discover/${cfg.mediaType}`, params, 15 * 60 * 1000);

    res.set("X-Cache", cached ? "HIT" : "MISS");
    res.set("Cache-Control", "public, max-age=300");
    res.json({
      results: (data.results || [])
        .slice(0, 12)
        .map((d) => normalizeItem(d, map, cfg.mediaType)),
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
    catalog = "kdrama",
    language = "en-US",
    sort_by = "popularity.desc",
    year = "",
    min_rating = "0",
    status = "all",
    page = "1",
  } = req.query;

  const cfg = getCatalogConfig(catalog);

  try {
    const { map } = await getGenresAndMap(cfg.mediaType, language);

    if (query.trim()) {
      const { data, cached } = await tmdbFetch(`/search/${cfg.mediaType}`, {
        query: query.trim(),
        language,
        page,
      });

      let filtered = data.results || [];

      if (cfg.originCountry) {
        if (cfg.mediaType === "tv") {
          filtered = filtered.filter(
            (d) => d.origin_country && d.origin_country.includes(cfg.originCountry)
          );
        } else {
          const langMap = { KR: "ko", JP: "ja", CN: "zh" };
          const targetLang = langMap[cfg.originCountry];
          if (targetLang) {
            filtered = filtered.filter((d) => d.original_language === targetLang);
          }
        }
      }

      if (cfg.withGenres) {
        const reqIds = cfg.withGenres.split(",").map(Number);
        filtered = filtered.filter((d) => reqIds.every((id) => (d.genre_ids || []).includes(id)));
      }

      if (genre && String(genre) !== "315058") {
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
        results: filtered.map((d) => normalizeItem(d, map, cfg.mediaType)),
      });
    }

    const discoverParams = buildDiscoverParams({
      cfg,
      region,
      language,
      sort_by,
      page,
      genre,
      provider,
      year,
      min_rating,
      status,
    });

    const { data, cached } = await tmdbFetch(`/discover/${cfg.mediaType}`, discoverParams);
    res.set("X-Cache", cached ? "HIT" : "MISS");
    res.set("Cache-Control", "public, max-age=180");

    res.json({
      page: data.page || 1,
      total_pages: Math.min(data.total_pages || 1, 500),
      total_results: data.total_results || 0,
      results: (data.results || []).map((d) => normalizeItem(d, map, cfg.mediaType)),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.get("/api/dramas/:id", async (req, res) => {
  const { id } = req.params;
  const region = req.query.region || "US";
  const mediaType = req.query.type === "movie" ? "movie" : "tv";
  const catalog = req.query.catalog || (mediaType === "movie" ? "kmovie" : "kdrama");
  const language = req.query.language || "en-US";
  const cfg = getCatalogConfig(catalog);

  try {
    const { data, cached } = await tmdbFetch(
      `/${mediaType}/${id}`,
      {
        language,
        append_to_response: "credits,watch/providers,recommendations,similar,videos",
      },
      30 * 60 * 1000
    );

    let overview = data.overview;
    if (!overview && language !== "en-US") {
      try {
        const fallback = await tmdbFetch(`/${mediaType}/${id}`, { language: "en-US" }, 30 * 60 * 1000);
        overview = fallback.data.overview;
      } catch {
        // ignore fallback errors
      }
    }

    const wpRoot = data["watch/providers"]?.results || {};
    const wpRegion = wpRoot[region] || wpRoot.US || wpRoot.KR || {};
    const formatProviders = (list = []) =>
      list.map((p) => ({
        provider_id: p.provider_id,
        provider_name: p.provider_name,
        logo_url: p.logo_path ? `${TMDB_IMG}/w92${p.logo_path}` : null,
      }));

    const videos = data.videos?.results || [];
    const trailer =
      videos.find((v) => v.site === "YouTube" && v.type === "Trailer") ||
      videos.find((v) => v.site === "YouTube");

    const langMap = { KR: "ko", JP: "ja", CN: "zh" };
    const matchesCatalog = (r) => {
      if (r.id === data.id) return false;
      if (cfg.originCountry) {
        const hasCountry = r.origin_country && r.origin_country.includes(cfg.originCountry);
        const hasLang = r.original_language === langMap[cfg.originCountry];
        if (!hasCountry && !hasLang) return false;
      }
      if (cfg.withGenres) {
        const reqIds = cfg.withGenres.split(",").map(Number);
        if (!reqIds.every((gid) => (r.genre_ids || []).includes(gid))) return false;
      }
      return true;
    };

    const combinedPool = [
      ...(data.recommendations?.results || []),
      ...(data.similar?.results || []),
    ];
    const seenRecIds = new Set();
    let recs = [];
    for (const r of combinedPool) {
      if (!seenRecIds.has(r.id) && matchesCatalog(r)) {
        seenRecIds.add(r.id);
        recs.push(r);
      }
    }

    if (recs.length < 4) {
      try {
        const genreIds = (data.genres || [])
          .map((g) => g.id)
          .filter((gid) => ![10764, 10767, 10763].includes(gid))
          .slice(0, 2)
          .join(",");
        const fallbackParams = {
          language,
          sort_by: "popularity.desc",
          page: 1,
          watch_region: region,
        };
        if (cfg.originCountry) fallbackParams.with_origin_country = cfg.originCountry;
        if (cfg.withGenres) {
          fallbackParams.with_genres = genreIds ? `${cfg.withGenres},${genreIds}` : cfg.withGenres;
        } else if (genreIds) {
          fallbackParams.with_genres = genreIds;
        }
        if (cfg.withoutGenres) fallbackParams.without_genres = cfg.withoutGenres;

        const fb = await tmdbFetch(`/discover/${mediaType}`, fallbackParams, 15 * 60 * 1000);
        for (const r of fb.data.results || []) {
          if (!seenRecIds.has(r.id) && r.id !== data.id) {
            seenRecIds.add(r.id);
            recs.push(r);
          }
        }
      } catch {
        // ignore fallback error
      }
    }

    res.set("X-Cache", cached ? "HIT" : "MISS");
    res.set("Cache-Control", "public, max-age=600");

    res.json({
      ...normalizeItem({ ...data, overview }, {}, mediaType),
      tagline: data.tagline || "",
      number_of_seasons: data.number_of_seasons || (mediaType === "movie" ? 0 : 1),
      number_of_episodes: data.number_of_episodes || 0,
      runtime: data.runtime || (data.episode_run_time ? data.episode_run_time[0] : 0) || 0,
      status: data.status || "Unknown",
      spoken_languages: (data.spoken_languages || []).map((l) => l.english_name || l.name).filter(Boolean),
      trailer_key: trailer ? trailer.key : null,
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
      recommendations: recs.slice(0, 8).map((r) => normalizeItem(r, {}, mediaType)),
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

async function warmCache() {
  try {
    await Promise.all([
      getGenresAndMap("tv", "en-US"),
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
    ]);
    console.log("TMDB cache pre-warmed.");
  } catch (err) {
    console.error("Cache pre-warm failed:", err.message);
  }
}

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`DramaList API server running on http://localhost:${PORT}`);
    warmCache();
  });
}

module.exports = app;
