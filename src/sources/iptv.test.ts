import { expect, it, vi } from "vite-plus/test";
import { get, set } from "idb-keyval";
import { getJson } from "../lib/http";
import { channelLanguages } from "./iptv";

vi.mock("idb-keyval", () => ({ createStore: vi.fn(), get: vi.fn(), set: vi.fn(async () => {}) }));
vi.mock("../lib/http", () => ({ getJson: vi.fn() }));

it("shares the persisted directory for a day and keeps it if a refresh fails", async () => {
  vi.useFakeTimers();
  try {
    const signal = new AbortController().signal;
    vi.mocked(get).mockResolvedValue({ updated: Date.now(), rows: [{ languages: ["en"] }] });
    expect(await channelLanguages(signal)).toEqual([{ value: "en", label: "English" }]);
    expect(getJson).not.toHaveBeenCalled();
    vi.advanceTimersByTime(86400000);
    vi.mocked(getJson).mockRejectedValue(new Error("offline"));
    expect(await channelLanguages(signal)).toHaveLength(1);
    expect(set).not.toHaveBeenCalled();
    vi.mocked(getJson).mockImplementation(async (url) =>
      url.endsWith("/streams.json") ? [{ title: "News", url: "https://example.org/live" }] : [],
    );
    await Promise.all([channelLanguages(signal), channelLanguages(signal)]);
    await channelLanguages(signal);
    expect(getJson).toHaveBeenCalledTimes(10);
    expect(set).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
