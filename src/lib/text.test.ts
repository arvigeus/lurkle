import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { cleanFilters, select, yearFields } from "../browse/fields";
import { browserRegion } from "./locale";
import { clock, plainText } from "./text";
import { secure, webLink } from "./url";

describe("plainText", () => {
  it("keeps line breaks and decodes entities", () => {
    expect(plainText("A<br>B &amp; C&#39;s &#x2014; <i>D</i>")).toBe("A\nB & C's — D");
  });

  it("leaves unknown or out-of-range entities as they are", () => {
    expect(plainText("&bogus; &#0; &#x110000;")).toBe("&bogus; &#0; &#x110000;");
  });

  it("turns empty text into nothing", () => {
    expect(plainText("<p> </p>")).toBeUndefined();
  });
});

describe("addresses", () => {
  it.each([
    ["https://a.example/x", "https://a.example/x"],
    ["http://a.example/x", undefined],
    ["https://user@a.example/", undefined],
    ["javascript:alert(1)", undefined],
    ["//a.example", undefined],
    [42, undefined],
  ])("secure(%j) is %j", (value, expected) => {
    expect(secure(value)).toBe(expected);
  });

  it("lets web links be HTTP but nothing else", () => {
    expect(webLink("http://a.example/")).toBe("http://a.example/");
    expect(webLink("data:text/html,x")).toBeUndefined();
  });
});

describe("cleanFilters", () => {
  const fields = [
    select("genre", "Genre", [{ value: "Drama", label: "Drama" }]),
    ...yearFields(1900),
  ];

  it("keeps offered and numeric values, trimmed", () => {
    expect(cleanFilters({ genre: " Drama ", minYear: "1990" }, fields)).toEqual({
      genre: "Drama",
      minYear: "1990",
    });
  });

  it("drops values the fields don't offer, unknown keys and non-numbers", () => {
    expect(cleanFilters({ genre: "Anime", minYear: "soon", other: "x" }, fields)).toEqual({});
  });
});

it("formats a clock", () => {
  expect(clock(245)).toBe("4:05");
  expect(clock(-3)).toBe("0:00");
});

describe("browserRegion", () => {
  afterEach(() => vi.unstubAllGlobals());
  const withLanguages = (languages: string[]) => {
    vi.stubGlobal("navigator", { languages });
    return browserRegion();
  };

  it("takes the first language's country, stated or implied", () => {
    expect(withLanguages(["de-AT", "en-US"])).toBe("AT");
    expect(withLanguages(["bg"])).toBe("BG");
  });

  it("falls back to US without a usable language", () => {
    expect(withLanguages([])).toBe("US");
    expect(withLanguages(["not a tag"])).toBe("US");
  });
});
