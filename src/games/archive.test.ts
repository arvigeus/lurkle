import { expect, it, vi } from "vite-plus/test";
import * as v from "valibot";
import { GameBookmarks } from "../schemas";
import { archivePlayer, archiveGames, archiveSource, webExtras } from "./archive";

it.each(["internetarcade", "softwarelibrary_msdos_games"] as const)(
  "loads %s as bookmarkable Web games",
  async (source) => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        response: {
          docs: [
            { identifier: "demo-1", title: "Demo" },
            { identifier: "../bad", title: "Bad" },
          ],
        },
      }),
    );
    try {
      const games = await archiveGames(source, new AbortController().signal);
      const q = new URL(fetcher.mock.calls[0][0] as string).searchParams.get("q");
      expect(q).toContain("collection:" + source);
      expect(q).toContain("emulator:*");
      expect(games).toHaveLength(1);
      const game = games[0];
      expect(game).toMatchObject({
        system: "Web",
        url: "https://archive.org/details/demo-1",
        art: "https://archive.org/services/img/demo-1",
      });
      expect(archiveSource(game)).toBe(source);
      expect(archivePlayer(game)).toBe("https://archive.org/embed/demo-1");
      expect(archivePlayer({ ...game, id: "local" })).toBeUndefined();
      expect(archivePlayer({ ...game, url: "https://example.org/details/demo-1" })).toBeUndefined();
      const favorite = { ...game, favorite: true };
      expect(v.parse(GameBookmarks, [favorite])).toEqual([favorite]);
      expect(webExtras(games, [{ ...game, id: "local" }]).size).toBe(0);
      expect(webExtras(games, []).get(game.id)).toEqual(game);
    } finally {
      fetcher.mockRestore();
    }
  },
);
