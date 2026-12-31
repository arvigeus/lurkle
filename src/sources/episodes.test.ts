import { afterEach, expect, it, vi } from "vite-plus/test";
import { cinemetaDetails } from "./cinemeta";
import { omdbEpisodes } from "./omdb";
import { tmdbEpisodes } from "./tmdb";
import { tvmazeEpisodes } from "./tvmaze";

afterEach(() => {
  vi.unstubAllGlobals();
});

function respond(data: unknown) {
  vi.stubGlobal("fetch", async () => Response.json(data));
  return new AbortController().signal;
}

it("uses Cinemeta episode scores and TVDB pages without borrowing show metadata", async () => {
  const signal = respond({
    meta: {
      imdbRating: "9.2",
      videos: [
        { season: 1, episode: 1, rating: "7.7", tvdb_id: 349232 },
        { season: 1, episode: 2, imdb_id: "tt0903747" },
      ],
    },
  });
  const episodes = (await cinemetaDetails("series", "tt0903747", signal)).episodes!.get(1)!;
  expect(episodes[0]).toMatchObject({
    rating: { source: "Cinemeta", score: 7.7 },
    link: "https://thetvdb.com/dereferrer/episode/349232",
  });
  expect(episodes[1].rating).toBeUndefined();
  expect(episodes[1].link).toBeUndefined();
});

it("uses the requested TMDB season and skips scores with no votes", async () => {
  const signal = respond({
    episodes: [
      { episode_number: 4, vote_average: 8.35, vote_count: 12 },
      { episode_number: 5, vote_average: 0, vote_count: 0 },
    ],
  });
  const [rated, unrated] = await tmdbEpisodes(42, 2, "key", signal);
  expect(rated).toMatchObject({
    rating: { source: "TMDB", score: 8.35 },
    link: "https://www.themoviedb.org/tv/42/season/2/episode/4",
  });
  expect(unrated.rating).toBeUndefined();
});

it("keeps TVmaze episode URLs and scores together", async () => {
  const link = "https://www.tvmaze.com/episodes/1/pilot";
  const signal = respond([{ season: 1, number: 1, rating: { average: 7 }, url: link }]);
  expect((await tvmazeEpisodes(1, 1, signal))[0]).toMatchObject({
    link,
    rating: { source: "TVmaze", score: 7 },
  });
});

it("links OMDb episodes to IMDb even when the score is unavailable", async () => {
  const signal = respond({ Episodes: [{ Episode: "1", imdbID: "tt1234567", imdbRating: "N/A" }] });
  const [episode] = await omdbEpisodes("tt1234568", 1, "key", signal);
  expect(episode.link).toBe("https://www.imdb.com/title/tt1234567/");
  expect(episode.rating).toBeUndefined();
});
