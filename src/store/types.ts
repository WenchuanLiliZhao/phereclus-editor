export interface DocRecord {
  id: string;
  text: string;
}

/**
 * Disk access for the demo. The fixtures implementation reads `fixtures/md`.
 * The File System Access implementation is a later browser backend. A product
 * build can reimplement this on PmApi without changing callers.
 */
export interface DocStore {
  list(): Promise<DocRecord[]>;
  load(id: string): Promise<string>;
  save(id: string, text: string): Promise<void>;
}
