import { People } from "../title/Credits";
import { createFeed } from "./feed";
import { FeedFooter } from "./FeedFooter";

export default function PeopleFeed(props: {
  anilist?: "staff" | "characters";
  manga?: boolean;
  query: string;
  token?: string;
  search: string;
}) {
  const { query, token, anilist, manga } = props;
  const feed = createFeed(
    async (cursor, signal) =>
      anilist
        ? (await import("../sources/anilist")).searchAnilistPeople(
            anilist,
            query,
            !!manga,
            Number(cursor ?? 1),
            signal,
          )
        : token
          ? (await import("../sources/tmdb")).searchTmdbPeople(
              query,
              Number(cursor ?? 1),
              token,
              signal,
            )
          : (await import("../sources/tvmaze")).searchTvmazePeople(query, signal),
    { key: (p) => String(p.tmdbPerson ?? p.tvmazePerson ?? p.anilistStaff ?? p.anilistCharacter) },
  );
  return (
    <>
      <People people={feed.items()} search={props.search} />
      <FeedFooter
        feed={feed}
        loading={anilist === "characters" ? "Loading characters…" : "Loading people…"}
        empty={anilist === "characters" ? "No characters found." : "No people found."}
      />
    </>
  );
}
