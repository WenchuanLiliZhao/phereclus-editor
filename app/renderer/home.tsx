/**
 * The notebooks of the open folder, and the asset directories beside them.
 * A cover opens a notebook. The button at the end of an asset opens that directory.
 */

import type { JSX } from "react";
import { Folder } from "lucide-react";
import { Kicker, List, ListRow, Masthead, MastheadDate, Sheet } from "phereclus";
import { UNTITLED_TITLE, type AssetSummary, type NotebookSummary, type OpenAppMenu } from "../contract.ts";
import { Shelf } from "../../src/components/shelf/index.tsx";
import { OpenIn } from "./open-in.tsx";
import { openWhere, type OpenWhere } from "./session.ts";
import styles from "./home.module.scss";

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
              return {
                id: notebook.id,
                title: shownTitle(notebook.title),
                detail: updated === null ? undefined : <MastheadDate date={updated} />,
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
