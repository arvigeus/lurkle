import { createRoot, createSignal, flush } from "solid-js";
import { expect, it, vi } from "vite-plus/test";
import { createFirmware } from "./firmware";

vi.mock("idb-keyval", () => {
  const files = new Map<string, unknown>();
  return {
    createStore: () => undefined,
    get: async (key: string) => files.get(key),
    set: async (key: string, file: unknown) => {
      files.set(key, file);
    },
    del: async (key: string) => {
      files.delete(key);
    },
  };
});

it("waits for a pending save when reopening a system and keeps shared cores separate", async () => {
  const [system, setSystem] = createSignal("Game Boy");
  const { firmware, dispose } = createRoot((dispose) => ({
    firmware: createFirmware(system),
    dispose,
  }));
  flush();
  try {
    await vi.waitFor(() => expect(firmware.state().pending).toBeFalsy());
    const file = new File(["data"], "test.zip");
    const pending = firmware.save(file);
    setSystem("Game Boy Color");
    flush();
    await vi.waitFor(() => expect(firmware.state().pending).toBeFalsy());
    expect(firmware.state().file).toBeUndefined();
    await pending;
    setSystem("Game Boy");
    flush();
    await vi.waitFor(() => expect(firmware.state().file?.name).toBe("test.zip"));
    const next = firmware.save(new File(["replacement"], "new.zip"));
    setSystem("");
    flush();
    setSystem("Game Boy");
    flush();
    await next;
    await vi.waitFor(() => expect(firmware.state().file?.name).toBe("new.zip"));
    await firmware.save();
    expect(firmware.state().file).toBeUndefined();
  } finally {
    dispose();
  }
});
