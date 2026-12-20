import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { providerEntry, readProviders } from "../providers/file";
import { sameProvider } from "../providers/provider";
import { downloadRom, gameAddress, gameProviders, resolveRomM } from "./providers";

const game = { id: "a".repeat(40), title: "One & Two", system: "Game Boy", crc: "123456AB" };
const base = "https://example.org/library";
const signal = new AbortController().signal;
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("game providers", () => {
  it("round trips game modes and encodes game values", () => {
    const rows = ["RomM", "RomM in Lurkle", "Direct ROM", "External link"].map((mode) => ({
      name: "Private",
      space: "Games",
      mode,
      url: mode.startsWith("RomM") ? base : base + "/{core}/{sha1}/{crc32}?q={serial|title}",
    }));
    const providers = readProviders(JSON.stringify(rows));
    expect(providers.map(providerEntry)).toEqual(rows);
    expect(gameAddress(providers[2], game)).toBe(
      base + "/gb/" + game.id + "/123456AB?q=One%20%26%20Two",
    );
    expect(() => gameAddress({ ...providers[2], url: base + "/{serial}" }, game)).toThrow(/serial/);
  });
  it.each([
    ["Movies", "Direct ROM", base],
    ["Games", "Direct stream", base],
    ["Games", "RomM", base + "/{id}"],
    ["Games", "RomM", "http://example.org"],
    ["Games", "RomM", base + "?token=test"],
  ])("rejects %s / %s / %s", (space, mode, url) => {
    expect(() => readProviders(JSON.stringify([{ space, mode, url, name: "Test" }]))).toThrow();
  });
  it("uses the session and resolves the server ID, falling back to CRC on a miss", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ id: 42, fs_name: "One & Two.gb" }));
    vi.stubGlobal("fetch", fetch);
    expect(await resolveRomM(base, game, signal)).toEqual({
      player: base + "/rom/42/ejs",
      content: base + "/api/roms/42/content/One%20%26%20Two.gb",
    });
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      base + "/api/roms/by-hash?sha1_hash=" + game.id,
      expect.objectContaining({ credentials: "include" }),
    );
    expect(fetch.mock.calls[1][0]).toBe(base + "/api/roms/by-hash?crc_hash=123456AB");
  });
  it("does not retry authorization errors", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 401 }));
    vi.stubGlobal("fetch", fetch);
    await expect(resolveRomM(base, game, signal)).rejects.toThrow(/Sign in/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("creates a temporary File without sending cookies to a generic host", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(new Uint8Array([1, 2, 3])));
    vi.stubGlobal("fetch", fetch);
    const file = await downloadRom(base + "/Test%20Game.gb", game, false, signal);
    expect(file.name).toBe("Test Game.gb");
    expect(file.size).toBe(3);
    expect(fetch.mock.calls[0][1].credentials).toBe("omit");
  });
  it("recognizes ZIPs from extensionless download endpoints", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(new Uint8Array([80, 75, 3, 4]))));
    expect((await downloadRom(base + "/game", game, false, signal)).name).toBe("game.zip");
  });
  it("rejects oversized files, empty downloads and login pages", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response("x", { headers: { "Content-Length": String(1024 ** 3 + 1) } }),
        )
        .mockResolvedValueOnce(new Response(""))
        .mockResolvedValueOnce(new Response("login", { headers: { "Content-Type": "text/html" } })),
    );
    for (const pattern of [/1 GiB/, /empty/, /Expected a ROM/])
      await expect(downloadRom(base, game, false, signal)).rejects.toThrow(pattern);
  });
});

describe("game title templates", () => {
  const [provider] = readProviders(
    JSON.stringify([{ space: "Games", name: "Example", url: base + "/{igdbSlug|slug}/play/" }]),
  );
  it("uses a clean local slug until IGDB maps the release", () => {
    const release = { ...game, title: "Adventure Island II (Asia) (En) (Pirate)" };
    expect(gameAddress(provider, release)).toBe(base + "/adventure-island-ii/play/");
    expect(gameAddress(provider, release, "https://www.igdb.com/games/another-title")).toBe(
      base + "/another-title/play/",
    );
    expect(gameAddress({ ...provider, url: base + "/{cleanTitle}?raw={title}" }, release)).toBe(
      base + "/Adventure%20Island%20II?raw=Adventure%20Island%20II%20(Asia)%20(En)%20(Pirate)",
    );
  });
  it.each([
    ["Legend of Zelda, The (USA) (Rev 1) [!]", "the-legend-of-zelda"],
    ["Pokémon - Red Version (USA, Europe)", "pokemon-red-version"],
    ["Kirby’s Dream Land (World)", "kirbys-dream-land"],
    ["Super Mario Bros. (Europe)", "super-mario-bros"],
  ])("formats %s", (title, slug) => {
    expect(gameAddress(provider, { ...game, title })).toBe(base + "/" + slug + "/play/");
  });
  it("disables IGDB-only templates without a valid match", () => {
    expect(() =>
      gameAddress(
        { ...provider, url: base + "/{igdbSlug}" },
        game,
        "https://example.org/games/wrong",
      ),
    ).toThrow(/igdbSlug/);
  });
});

describe("game platform filters and release years", () => {
  const entry = {
    name: "Example",
    space: "Games",
    mode: "External link",
    platforms: ["DOS", "Game Boy"],
    url: base + "/{slug}-{year}/",
  };
  const [limited, all] = readProviders(JSON.stringify([entry, { ...entry, platforms: undefined }]));
  it("preserves filters, matches exact platforms and keeps provider order", () => {
    expect(providerEntry(limited)).toEqual(entry);
    expect(gameProviders([limited, all], "DOS")).toEqual([limited, all]);
    expect(gameProviders([limited, all], "Game Boy Color")).toEqual([all]);
    expect(sameProvider(limited, all)).toBe(false);
    expect(sameProvider(limited, { ...limited, platforms: ["Game Boy", "DOS"] })).toBe(true);
  });
  it("rejects broken filters instead of treating them as global", () => {
    for (const platforms of [[], ["Missing"], ["DOS", "DOS"], "DOS"])
      expect(() => readProviders(JSON.stringify([{ ...entry, platforms }]))).toThrow();
    expect(() =>
      readProviders(JSON.stringify([{ ...entry, space: "Movies", url: base }])),
    ).toThrow();
  });
  it("uses the metadata year first and falls back to a dated title", () => {
    const dos = { ...game, system: "DOS", title: "Prince of Persia (1990) (USA)" };
    expect(gameAddress(limited, dos)).toBe(base + "/prince-of-persia-1990/");
    expect(gameAddress(limited, dos, undefined, "1991")).toBe(base + "/prince-of-persia-1991/");
    expect(() => gameAddress(limited, game)).toThrow(/year/);
  });
});
