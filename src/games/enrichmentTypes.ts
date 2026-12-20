export type Enrichment = {
  problem?: string;
  igdb?: string;
  summary?: string;
  aiDescription?: string;
  developer?: string;
  publisher?: string;
  year?: string;
  genres?: string;
  modes?: string;
  franchises?: string;
  rating?: string;
  videos?: { name: string; url: string }[];
  screenshots?: string[];
};
