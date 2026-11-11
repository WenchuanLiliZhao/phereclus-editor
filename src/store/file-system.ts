import type { DocRecord, DocStore } from "./types.ts";

interface FileEntry {
  kind: string;
  name: string;
  getFile(): Promise<File>;
}

interface DirectoryEntry {
  values(): AsyncIterable<FileEntry>;
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<{
    getFile(): Promise<File>;
    createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  }>;
}

function picker(): (() => Promise<DirectoryEntry>) | undefined {
  const candidate = (
    window as Window & { showDirectoryPicker?: () => Promise<DirectoryEntry> }
  ).showDirectoryPicker;
  return candidate?.bind(window);
}

export function fileSystemAccessAvailable(): boolean {
  return picker() != null;
}

/** Browser folder backend. `save` writes the named markdown file in that folder. */
export async function pickDirectoryStore(): Promise<DocStore> {
  const open = picker();
  if (!open) throw new Error("File System Access API is not available");
  const dir = await open();
  return {
    async list(): Promise<DocRecord[]> {
      const records: DocRecord[] = [];
      for await (const entry of dir.values()) {
        if (entry.kind !== "file" || !entry.name.endsWith(".md")) continue;
        const file = await entry.getFile();
        records.push({ id: entry.name, text: await file.text() });
      }
      records.sort((a, b) => a.id.localeCompare(b.id));
      return records;
    },
    async load(id: string): Promise<string> {
      const handle = await dir.getFileHandle(id);
      return (await handle.getFile()).text();
    },
    async save(id: string, text: string): Promise<void> {
      const handle = await dir.getFileHandle(id, { create: true });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
    },
  };
}
