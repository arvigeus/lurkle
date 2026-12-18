// Fixed choices of each catalog's filters. They live apart from the catalogs'
// code, so the filter dialog needs none of it until a catalog answers.

const SHARED_GENRES = {
  Animation: 16,
  Comedy: 35,
  Crime: 80,
  Documentary: 99,
  Drama: 18,
  Family: 10751,
  Mystery: 9648,
  Western: 37,
};
export const TMDB_GENRES: Record<"movies" | "series", Record<string, number>> = {
  movies: {
    ...SHARED_GENRES,
    Action: 28,
    Adventure: 12,
    Fantasy: 14,
    History: 36,
    Horror: 27,
    Music: 10402,
    Romance: 10749,
    "Science Fiction": 878,
    "TV Movie": 10770,
    Thriller: 53,
    War: 10752,
  },
  series: {
    ...SHARED_GENRES,
    "Action & Adventure": 10759,
    Kids: 10762,
    News: 10763,
    Reality: 10764,
    "Sci-Fi & Fantasy": 10765,
    Soap: 10766,
    Talk: 10767,
    "War & Politics": 10768,
  },
};

/** The genres Cinemeta's manifest lists. */
export const CINEMETA_GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Biography",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "History",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Sport",
  "Thriller",
  "War",
  "Western",
];

export const TVMAZE_GENRES = [
  "Action",
  "Adventure",
  "Anime",
  "Comedy",
  "Crime",
  "Drama",
  "Fantasy",
  "Horror",
  "Mystery",
  "Romance",
  "Science-Fiction",
  "Thriller",
];

export const ANIME_GENRES = [
  "Action",
  "Adventure",
  "Comedy",
  "Drama",
  "Ecchi",
  "Fantasy",
  "Horror",
  "Mahou Shoujo",
  "Mecha",
  "Music",
  "Mystery",
  "Psychological",
  "Romance",
  "Sci-Fi",
  "Slice of Life",
  "Sports",
  "Supernatural",
  "Thriller",
];
export const ANIME_SEASONS = { WINTER: "Winter", SPRING: "Spring", SUMMER: "Summer", FALL: "Fall" };
export const ANIME_STATUS = {
  RELEASING: "Airing",
  FINISHED: "Finished",
  NOT_YET_RELEASED: "Upcoming",
  HIATUS: "On hiatus",
  CANCELLED: "Cancelled",
};

export const BOOK_SORTS = { trending: "Trending", new: "Newest", old: "Oldest" };
