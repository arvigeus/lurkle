import { createRoot } from "solid-js";
import { expect, it, vi } from "vite-plus/test";
import { createSharedRequest } from "./fetching";

it("shares pending and empty results until the title closes", async () => {
  const load = vi.fn((_signal: AbortSignal) => Promise.resolve(undefined));
  const { request, dispose } = createRoot((dispose) => ({
    request: createSharedRequest(load),
    dispose,
  }));
  expect(load).not.toHaveBeenCalled();
  const first = request();
  expect(request()).toBe(first);
  await first;
  expect(request()).toBe(first);
  expect(load).toHaveBeenCalledOnce();
  dispose();
  expect(load.mock.calls[0][0].aborted).toBe(true);
});

it("allows a failed plot lookup to be retried", async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("plot");
  const { request, dispose } = createRoot((dispose) => ({
    request: createSharedRequest(load),
    dispose,
  }));
  await expect(request()).rejects.toThrow("offline");
  await expect(request()).resolves.toBe("plot");
  dispose();
});
