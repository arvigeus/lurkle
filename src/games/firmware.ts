import { unzipSync } from "fflate";
import { createStore, del, get, set } from "idb-keyval";
import { createEffect, createSignal } from "solid-js";

// Separate from game entries so deleting a ROM or restoring bookmarks never touches firmware.
const storage = createStore("lurkle-firmware", "systems");
type Archive = { name: string; buffer: ArrayBuffer };
export type FirmwareState = { names?: Set<string>; file?: File; pending?: boolean; error?: string };

// Read only the central directory. EmulatorJS flattens paths when extracting BIOS files.
export function archiveNames(buffer: ArrayBuffer) {
  const names = new Set<string>();
  try {
    unzipSync(new Uint8Array(buffer), {
      filter: (entry) => {
        const name = entry.name.split("/").pop();
        if (name && entry.originalSize > 0) names.add(name);
        return false;
      },
    });
    return names;
  } catch {
    return undefined;
  }
}

// Opening another game can race the file read before the IndexedDB write starts.
const writes = new Map<string, Promise<Set<string> | undefined>>();
async function read(name: string) {
  await writes.get(name);
  return get<Archive>(name, storage);
}

async function write(name: string, file?: File) {
  if (!file) {
    await del(name, storage);
    return undefined;
  }
  const buffer = await file.arrayBuffer();
  await set(name, { name: file.name, buffer }, storage);
  return archiveNames(buffer);
}

export function createFirmware(system: () => string | undefined) {
  const [state, setState] = createSignal<FirmwareState>({});
  let revision = 0;
  createEffect(system, (name) => {
    const id = ++revision;
    if (!name || name === "Web") {
      setState({});
      return;
    }
    setState({ pending: true });
    void read(name)
      .then((archive) => {
        if (id !== revision) return;
        setState({
          names: archive && archiveNames(archive.buffer),
          file: archive && new File([archive.buffer], archive.name, { type: "application/zip" }),
        });
      })
      .catch(() => {
        if (id === revision)
          setState({
            error: "Could not read this system’s BIOS. Check browser storage permissions.",
          });
      });
  });

  async function save(file?: File) {
    const name = system();
    if (!name || name === "Web" || state().pending) return;
    const previous = state();
    const id = ++revision;
    setState({ ...previous, pending: true });
    const pending = write(name, file);
    writes.set(name, pending);
    try {
      const names = await pending;
      if (id === revision) setState({ file, names });
    } catch {
      if (id === revision)
        setState({
          ...previous,
          error:
            "Could not update this system’s BIOS. Check available space and storage permissions.",
        });
    } finally {
      writes.delete(name);
    }
  }
  return { state, save };
}
export type Firmware = ReturnType<typeof createFirmware>;
