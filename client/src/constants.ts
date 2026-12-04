import type { CatalogId } from "./types";

export const CATALOG_ITEMS: { value: CatalogId; label: string; shortLabel: string }[] = [
  { value: "kdrama", label: "K-Drama (Korean Series)", shortLabel: "K-Drama" },
  { value: "kmovie", label: "Korean Movies", shortLabel: "K-Movies" },
  { value: "jdrama", label: "Japanese Drama (J-Drama)", shortLabel: "J-Drama" },
  { value: "jmovie", label: "Japanese Movies", shortLabel: "J-Movies" },
  { value: "anime", label: "Japanese Anime", shortLabel: "Anime" },
  { value: "cdrama", label: "Chinese Drama (C-Drama)", shortLabel: "C-Drama" },
  { value: "international", label: "International Series", shortLabel: "International" },
  { value: "intl_movies", label: "International Movies", shortLabel: "Intl Movies" },
];

export const LANGUAGE_ITEMS = [
  { value: "en-US", label: "English" },
  { value: "hi-IN", label: "Hindi (हिन्दी)" },
  { value: "ko-KR", label: "Korean (한국어)" },
  { value: "ja-JP", label: "Japanese (日本語)" },
];

export const REGION_ITEMS = [
  { value: "US", label: "United States (US)" },
  { value: "IN", label: "India (IN)" },
  { value: "KR", label: "South Korea (KR)" },
  { value: "JP", label: "Japan (JP)" },
  { value: "GB", label: "United Kingdom (GB)" },
  { value: "CA", label: "Canada (CA)" },
];

export function getCatalogLabel(catalog: CatalogId): string {
  return CATALOG_ITEMS.find((c) => c.value === catalog)?.shortLabel || "K-Drama";
}

export function isMovieCatalog(catalog: CatalogId): boolean {
  return catalog === "kmovie" || catalog === "jmovie" || catalog === "intl_movies";
}
