import { afterEach, expect, it, vi } from "vite-plus/test";
import { keepScreenAwake } from "./wakeLock";

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup() {
  const page = Object.assign(new EventTarget(), { hidden: false });
  const lock = Object.assign(new EventTarget(), {
    release: vi.fn(async () => {}),
    released: false,
  });
  const request = vi.fn(async () => lock);
  vi.stubGlobal("document", page);
  vi.stubGlobal("navigator", { wakeLock: { request } });
  const report = vi.fn();
  return { page, lock, request, report };
}

it("releases on hide and close and requests again on return", async () => {
  const { page, lock, request, report } = setup();
  const close = keepScreenAwake(report);
  await Promise.resolve();
  expect(request).toHaveBeenCalledWith("screen");
  expect(report).toHaveBeenLastCalledWith(true);
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  expect(lock.release).toHaveBeenCalledTimes(1);
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(2);
  close();
  expect(lock.release).toHaveBeenCalledTimes(2);
  page.dispatchEvent(new Event("visibilitychange"));
  expect(request).toHaveBeenCalledTimes(2);
});

it("releases a late grant after closing", async () => {
  const { lock, report } = setup();
  keepScreenAwake(report)();
  await Promise.resolve();
  expect(lock.release).toHaveBeenCalledOnce();
  expect(report).not.toHaveBeenCalled();
});

it("reports when the browser denies or revokes a lock", async () => {
  const { lock, report, request } = setup();
  const stop = keepScreenAwake(report);
  await Promise.resolve();
  lock.dispatchEvent(new Event("release"));
  expect(report).toHaveBeenLastCalledWith(false);
  stop();
  report.mockClear();
  request.mockRejectedValueOnce(new Error("Low battery"));
  const close = keepScreenAwake(report);
  await Promise.resolve();
  expect(report).toHaveBeenCalledWith(false);
  close();
});
