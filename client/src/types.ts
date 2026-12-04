export type MediaType = "tv" | "movie";

export type CatalogId =
  | "kdrama"
  | "kmovie"
  | "jdrama"
  | "jmovie"
  | "anime"
  | "cdrama"
  | "international"
  | "intl_movies";

export interface Genre {
  id: number;
  name: string;
}

export interface DramaSummary {
  id: number;
  media_type: MediaType;
  name: string;
  original_name: string;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  first_air_date: string;
  year: string;
  vote_average: number;
  vote_count: number;
  popularity: number;
  genre_ids: number[];
  genres: string[];
  origin_country: string[];
  original_language: string;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_url?: string | null;
}

export interface WatchProvider {
  provider_id: number;
  provider_name: string;
  logo_url: string | null;
}

export interface DramaDetail extends DramaSummary {
  tagline: string;
  number_of_seasons: number;
  number_of_episodes: number;
  runtime: number;
  status: string;
  spoken_languages?: string[];
  trailer_key: string | null;
  networks: { id: number; name: string; logo_url: string | null }[];
  cast: CastMember[];
  watch_providers: {
    flatrate?: WatchProvider[];
    free?: WatchProvider[];
    ads?: WatchProvider[];
    link: string | null;
  };
  recommendations: DramaSummary[];
}

export interface DramaFilters {
  catalog: CatalogId;
  language: string;
  query: string;
  genre: string;
  provider: string;
  region: string;
  sort_by: string;
  year: string;
  min_rating: number;
  status: string;
  page: number;
}

export interface DramasResponse {
  page: number;
  total_pages: number;
  total_results: number;
  results: DramaSummary[];
}

export interface BootstrapResponse {
  genres: Genre[];
  trending: DramaSummary[];
  discover: DramasResponse;
}
