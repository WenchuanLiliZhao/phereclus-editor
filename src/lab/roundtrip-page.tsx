import { useEffect, useState } from "react";
import { adapterByName, adapters } from "../harness/registry.ts";
import { createFixturesStore } from "../store/fixtures.ts";
import { fileSystemAccessAvailable, pickDirectoryStore } from "../store/file-system.ts";
import type { DocStore } from "../store/types.ts";
import { DiffView } from "./diff-view.tsx";

const fixtures = createFixturesStore();

export function RoundtripPage() {
  const [source, setSource] = useState("Field notes\n===\n");
  const [adapterName, setAdapterName] = useState(adapters[0]?.name ?? "identity");
  const [store, setStore] = useState<DocStore>(fixtures);
  const [docs, setDocs] = useState<{ id: string }[]>([]);
  const [message, setMessage] = useState("");

  const adapter = adapterByName(adapterName) ?? adapters[0];
  const [serialized, setSerialized] = useState("");

  useEffect(() => {
    if (!adapter) return;
    let cancelled = false;
    void (async () => {
      try {
        const loaded = await adapter.load(source);
        const text = await adapter.serialize(loaded);
        adapter.release?.(loaded);
        if (!cancelled) setSerialized(text);
      } catch (error) {
        if (!cancelled) {
          setSerialized(error instanceof Error ? error.message : "serialize failed");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adapter, source]);

  async function refresh(next: DocStore) {
    const list = await next.list();
    setDocs(list.map((record) => ({ id: record.id })));
  }

  return (
    <main className="page">
      <h1>Round trip</h1>
      <div className="toolbar">
        <label>
          Adapter
          <select
            aria-label="Adapter"
            value={adapter?.name}
            onChange={(event) => setAdapterName(event.target.value)}
          >
            {adapters.map((item) => (
              <option key={item.name} value={item.name}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            void refresh(store);
          }}
        >
          List documents
        </button>
        <button
          type="button"
          disabled={!fileSystemAccessAvailable()}
          onClick={() => {
            void pickDirectoryStore()
              .then((next) => {
                setStore(next);
                setMessage("");
                return refresh(next);
              })
              .catch((error: unknown) => {
                setMessage(error instanceof Error ? error.message : "open failed");
              });
          }}
        >
          Open folder
        </button>
        <label>
          Document
          <select
            aria-label="Document"
            defaultValue=""
            onChange={(event) => {
              const id = event.target.value;
              if (!id) return;
              void store.load(id).then(setSource);
            }}
          >
            <option value="">Choose</option>
            {docs.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.id}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message ? <p>{message}</p> : null}
      <div className="columns">
        <label className="column">
          Source
          <textarea
            aria-label="Source"
            value={source}
            onChange={(event) => setSource(event.target.value)}
            spellCheck={false}
          />
        </label>
        <div className="column">
          <p>Serialized</p>
          <pre data-testid="serialized">{serialized}</pre>
          <DiffView before={source} after={serialized} />
        </div>
      </div>
    </main>
  );
}
