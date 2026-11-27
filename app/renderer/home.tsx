/**
 * The notebooks of the open folder, and the asset directories beside them.
 * A cover opens a notebook. Notebooks are opened, set, and removed from here.
 * The button at the end of an asset opens that directory.
 */

import type { JSX } from "react";
import { Folder } from "lucide-react";
import { Kicker, Masthead, MastheadDate, Sheet } from "../../src/combinations/sheet";
import { List } from "../../src/components/list";
import { ListRow } from "../../src/components/list-row";
import { UNTITLED_TITLE, type AssetSummary, type NotebookSummary, type OpenAppMenu } from "../contract.ts";
import { Shelf } from "../../src/components/shelf/index.tsx";
import { OpenIn } from "./open-in.tsx";
import { openWhere, type OpenWhere } from "./session.ts";
import styles from "./home.module.scss";
import warning from "./warning.module.scss";

function shownTitle(title: string): string {
  return title.length === 0 ? UNTITLED_TITLE : title;
}

function readUpdated(updated: string): Date | null {
  if (updated.trim() === "") return null;
  const date = new Date(updated);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function HomeView(props: {
  notebooks: readonly NotebookSummary[];
  assets: readonly AssetSummary[];
  apps: OpenAppMenu | null;
  onOpen: (id: string, where: OpenWhere) => void;
  onOpenAsset: (assetId: string, appId: string) => void;
  onCopyAsset: (assetId: string) => void;
  onCreate: () => void;
  onOpenSettings: (id: string) => void;
  onDelete: (id: string, title: string) => void;
}): JSX.Element {
  return (
    <div className={styles.folio}>
      <div className={styles.page}>
        <Sheet variant="documentation" className={styles.sheet}>
          <Masthead title="Notebooks" />
          <Shelf
            label="Notebooks"
            actionsLabel="Notebook actions"
            items={props.notebooks.map((notebook) => {
              const updated = readUpdated(notebook.updated);
              const name = shownTitle(notebook.title);
              return {
                id: notebook.id,
                title: name,
                detail: updated === null ? undefined : <MastheadDate date={updated} />,
                actions: [
                  {
                    key: "tab",
                    label: "Open in new tab",
                    onSelect: () => props.onOpen(notebook.id, "new-tab"),
                  },
                  {
                    key: "settings",
                    label: "Notebook settings",
                    onSelect: () => props.onOpenSettings(notebook.id),
                  },
                  {
                    key: "delete",
                    label: <span className={warning.label}>Delete notebook</span>,
                    onSelect: () => props.onDelete(notebook.id, name),
                  },
                ],
              };
            })}
            onOpen={(id: string, event: { metaKey: boolean }) => props.onOpen(id, openWhere(event))}
            newLabel="New notebook"
            onNew={props.onCreate}
          />
          {props.assets.length === 0 ? null : (
            <div className={styles.assets}>
              <Kicker>Assets</Kicker>
              <List
                label="Assets"
                items={props.assets.map((asset) => ({
                  id: asset.id,
                  content: (
                    <div className={styles.line}>
                      <ListRow icon={Folder} label={asset.id} />
                      <OpenIn
                        apps={props.apps}
                        onOpen={(appId) => {
                          props.onOpenAsset(asset.id, appId);
                        }}
                        onCopy={() => {
                          props.onCopyAsset(asset.id);
                        }}
                      />
                    </div>
                  ),
                }))}
              />
            </div>
          )}
        </Sheet>
      </div>
    </div>
  );
}
