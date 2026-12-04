import type {
  BootstrapResponse,
  CatalogId,
  DramaDetail,
  DramaFilters,
  DramasResponse,
  DramaSummary,
  Genre,
  MediaType,
} from "./types";

const clientCache = new Map<string, { data: unknown; expiresAt: number }>();

async function cachedFetch<T>(url: string, ttlMs = 5 * 60 * 1000): Promise<T> {
  const hit = clientCache.get(url);
  if (hit && Date.now() < hit.expiresAt) {
    return hit.data as T;
  }

  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error(err.error || `Request failed (${res.status})`);
  }

  const data = (await res.json()) as T;
  clientCache.set(url, { data, expiresAt: Date.now() + ttlMs });
  return data;
}

export function clearClientCache() {
  clientCache.clear();
}

export async function fetchBootstrap(
  region: string,
  catalog: CatalogId,
  language: string
): Promise<BootstrapResponse> {
  const params = new URLSearchParams({ region, catalog, language });
  const data = await cachedFetch<BootstrapResponse>(
    `/api/bootstrap?${params.toString()}`,
    5 * 60 * 1000
  );
  const defaultDiscoverUrl = `/api/dramas?${new URLSearchParams({
    catalog,
    language,
    region,
    sort_by: "popularity.desc",
    page: "1",
  }).toString()}`;
  clientCache.set(defaultDiscoverUrl, {
    data: data.discover,
    expiresAt: Date.now() + 5 * 60 * 1000,
  });
  return data;
}

export async function fetchGenres(
  catalog: CatalogId,
  language: string
): Promise<{ genres: Genre[] }> {
  const params = new URLSearchParams({ catalog, language });
  return cachedFetch(`/api/genres?${params.toString()}`, 60 * 60 * 1000);
}

export async function fetchTrending(
  region: string,
  catalog: CatalogId,
  language: string
): Promise<{ results: DramaSummary[] }> {
  const params = new URLSearchParams({ region, catalog, language });
  return cachedFetch(`/api/dramas/trending?${params.toString()}`, 5 * 60 * 1000);
}

export async function fetchDramas(filters: DramaFilters): Promise<DramasResponse> {
  const params = new URLSearchParams();
  params.set("catalog", filters.catalog);
  params.set("language", filters.language);
  if (filters.query) params.set("query", filters.query);
  if (filters.genre) params.set("genre", filters.genre);
  if (filters.provider && filters.provider !== "all") params.set("provider", filters.provider);
  if (filters.region) params.set("region", filters.region);
  if (filters.sort_by) params.set("sort_by", filters.sort_by);
  if (filters.year) params.set("year", filters.year);
  if (filters.min_rating > 0) params.set("min_rating", String(filters.min_rating));
  if (filters.status && filters.status !== "all") params.set("status", filters.status);
  params.set("page", String(filters.page));

  return cachedFetch(`/api/dramas?${params.toString()}`, 5 * 60 * 1000);
}

export async function fetchDramaDetail(
  id: number,
  region: string,
  mediaType: MediaType = "tv",
  language = "en-US",
  catalog: CatalogId = "kdrama"
): Promise<DramaDetail> {
  const params = new URLSearchParams({ region, type: mediaType, language, catalog });
  return cachedFetch(`/api/dramas/${id}?${params.toString()}`, 15 * 60 * 1000);
}
