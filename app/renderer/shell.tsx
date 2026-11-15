/**
 * The product window. It holds the page tree, the trash, the tabs open in
 * this window, and the documents already read. A tab keeps the pages it has
 * shown. The trash tab lists the pages that were moved out of the tree.
 */

import { useEffect, useRef, useState } from "react";
import type { DirectoryItem } from "phereclus";
import {
  BODY_VERSION,
  type DocNode,
  type MetaPatch,
  type PageNode,
  type TrashedPage,
  type WorkspaceListing,
} from "../contract.ts";
import { movedPage } from "./tree.ts";
import { Page } from "./page.tsx";
import {
  activateTab as activate,
  back,
  canBack,
  canForward,
  closeTab as close,
  currentPage,
  emptySession,
  forgetPages,
  forward,
  openTrash,
  openTrashedPage,
  renamePage,
  showPage,
  tabViews,
  trashTabId,
  type OpenWhere,
  type Session,
} from "./session.ts";
import { Sidebar } from "./sidebar.tsx";
import { TrashList } from "./trash.tsx";
import styles from "./shell.module.scss";
import { Tabs } from "./tabs.tsx";

const writeDelay = 400;

type PendingWrite = {
  doc?: DocNode;
  patch?: MetaPatch;
  bodyTimer?: number;
  metaTimer?: number;
};

function collectTitles(nodes: readonly PageNode[], titles: Map<string, string>) {
  for (const node of nodes) {
    titles.set(node.id, node.title);
    collectTitles(node.children, titles);
  }
}

function nodesFromItems(items: readonly DirectoryItem[], titles: ReadonlyMap<string, string>): PageNode[] {
  return items.map((item) => ({
    id: item.id,
    title: titles.get(item.id) ?? "",
    children: nodesFromItems(item.children ?? [], titles),
  }));
}

function withTitle(nodes: readonly PageNode[], id: string, title: string): readonly PageNode[] {
  if (nodes.length === 0) return nodes;
  let changed = false;
  const next = nodes.map((node) => {
    const children = withTitle(node.children, id, title);
    const nextTitle = node.id === id ? title : node.title;
    if (nextTitle === node.title && children === node.children) return node;
    changed = true;
    return { id: node.id, title: nextTitle, children };
  });
  return changed ? next : nodes;
}

function findTitle(nodes: readonly PageNode[], id: string): string | undefined {
  for (const node of nodes) {
    if (node.id === id) return node.title;
    const nested = findTitle(node.children, id);
    if (nested !== undefined) return nested;
  }
  return undefined;
}

function findTrashTitle(pages: readonly TrashedPage[], id: string): string | undefined {
  for (const page of pages) {
    if (page.id === id) return page.title;
  }
  return undefined;
}

function withTrashTitle(pages: readonly TrashedPage[], id: string, title: string): readonly TrashedPage[] {
  let changed = false;
  const next = pages.map((page) => {
    if (page.id !== id || page.title === title) return page;
    changed = true;
    return { id: page.id, title, parentId: page.parentId, index: page.index };
  });
  return changed ? next : pages;
}

function dropBodies(current: Map<string, DocNode>, ids: ReadonlySet<string>): Map<string, DocNode> {
  let changed = false;
  const next = new Map(current);
  for (const id of ids) {
    if (next.delete(id)) changed = true;
  }
  return changed ? next : current;
}

function pageIds(node: PageNode): string[] {
  return [node.id, ...node.children.flatMap(pageIds)];
}

function subtreeIds(nodes: readonly PageNode[], id: string): string[] {
  for (const node of nodes) {
    if (node.id === id) return pageIds(node);
    const nested = subtreeIds(node.children, id);
    if (nested.length > 0) return nested;
  }
  return [];
}

export function Shell() {
  const [tree, setTree] = useState<readonly PageNode[]>([]);
  const [trash, setTrash] = useState<readonly TrashedPage[]>([]);
  const [session, setSession] = useState<Session>(emptySession);
  const [bodies, setBodies] = useState<Map<string, DocNode>>(() => new Map());

  const treeRef = useRef(tree);
  treeRef.current = tree;
  const treeEpoch = useRef(0);
  const folderEpoch = useRef(0);
  const tabIds = useRef(0);
  const pendingWrites = useRef(new Map<string, PendingWrite>());
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  const page = currentPage(session);
  const activePageId = page?.id ?? null;

  function allocateTabId(): string {
    tabIds.current += 1;
    return `tab-${tabIds.current}`;
  }

  function discardPending() {
    for (const pending of pendingWrites.current.values()) {
      if (pending.bodyTimer !== undefined) window.clearTimeout(pending.bodyTimer);
      if (pending.metaTimer !== undefined) window.clearTimeout(pending.metaTimer);
    }
    pendingWrites.current.clear();
  }

  function dropPending(ids: ReadonlySet<string>) {
    for (const id of ids) {
      const pending = pendingWrites.current.get(id);
      if (pending === undefined) continue;
      if (pending.bodyTimer !== undefined) window.clearTimeout(pending.bodyTimer);
      if (pending.metaTimer !== undefined) window.clearTimeout(pending.metaTimer);
      pendingWrites.current.delete(id);
    }
  }

  function flushPending(): Promise<void> {
    const api = window.workspace;
    const jobs = [...pendingWrites.current.entries()];
    pendingWrites.current.clear();
    for (const [, job] of jobs) {
      if (job.bodyTimer !== undefined) window.clearTimeout(job.bodyTimer);
      if (job.metaTimer !== undefined) window.clearTimeout(job.metaTimer);
    }
    if (!api || jobs.length === 0) return Promise.resolve();
    const writes: Promise<unknown>[] = [];
    for (const [id, job] of jobs) {
      if (job.doc !== undefined) writes.push(api.writeBody(id, { version: BODY_VERSION, doc: job.doc }));
      if (job.patch !== undefined) writes.push(api.updateMeta(id, job.patch));
    }
    return Promise.all(writes).then(
      () => undefined,
      () => undefined,
    );
  }

  flushRef.current = flushPending;

  function scheduleBody(id: string, doc: DocNode) {
    const existing = pendingWrites.current.get(id) ?? {};
    if (existing.bodyTimer !== undefined) window.clearTimeout(existing.bodyTimer);
    const bodyTimer = window.setTimeout(() => {
      const current = pendingWrites.current.get(id);
      if (current === undefined || current.doc === undefined) return;
      const pendingDoc = current.doc;
      if (current.patch === undefined) pendingWrites.current.delete(id);
      else pendingWrites.current.set(id, { patch: current.patch, metaTimer: current.metaTimer });
      if (!window.workspace) return;
      void window.workspace.writeBody(id, { version: BODY_VERSION, doc: pendingDoc });
    }, writeDelay);
    pendingWrites.current.set(id, { ...existing, doc, bodyTimer });
  }

  function scheduleMeta(id: string, patch: MetaPatch) {
    const existing = pendingWrites.current.get(id) ?? {};
    if (existing.metaTimer !== undefined) window.clearTimeout(existing.metaTimer);
    const metaTimer = window.setTimeout(() => {
      const current = pendingWrites.current.get(id);
      if (current === undefined || current.patch === undefined) return;
      const pendingPatch = current.patch;
      if (current.doc === undefined) pendingWrites.current.delete(id);
      else pendingWrites.current.set(id, { doc: current.doc, bodyTimer: current.bodyTimer });
      if (!window.workspace) return;
      void window.workspace.updateMeta(id, pendingPatch);
    }, writeDelay);
    pendingWrites.current.set(id, { ...existing, patch, metaTimer });
  }

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const epoch = treeEpoch.current;
    let cancelled = false;
    void api.listTree().then(
      (next) => {
        if (cancelled || treeEpoch.current !== epoch) return;
        showListing(next);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      void flushRef.current();
    };
  }, [activePageId]);

  useEffect(() => {
    const id = activePageId;
    const api = window.workspace;
    if (id === null || !api) return;
    if (bodies.has(id)) return;
    const epoch = folderEpoch.current;
    void api.readBody(id).then(
      (body) => {
        if (folderEpoch.current !== epoch) return;
        setBodies((current) => {
          if (current.has(id)) return current;
          const next = new Map(current);
          next.set(id, body.doc);
          return next;
        });
      },
      () => undefined,
    );
  }, [activePageId, bodies]);

  function showListing(listing: WorkspaceListing) {
    setTree(listing.tree);
    setTrash(listing.trash);
  }

  function openPage(id: string, title: string, where: OpenWhere = "current") {
    const tabId = allocateTabId();
    setSession((current) => showPage(current, { id, title }, where, tabId));
  }

  function openFromTrash(id: string, title: string) {
    const tabId = allocateTabId();
    setSession((current) => openTrashedPage(current, { id, title }, tabId));
  }

  function openTrashTab() {
    setSession((current) => openTrash(current));
  }

  function closeTab(id: string) {
    setSession((current) => close(current, id));
  }

  function activateTab(id: string) {
    setSession((current) => activate(current, id));
  }

  async function openFolder() {
    const api = window.workspace;
    if (!api) return;
    await flushRef.current();
    try {
      const next = await api.openFolder();
      if (next === null) return;
      discardPending();
      treeEpoch.current += 1;
      folderEpoch.current += 1;
      showListing(next);
      setSession(emptySession);
      setBodies(new Map());
    } catch {
      return;
    }
  }

  async function createPage(parentId: string | null, where: OpenWhere = "current") {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const created = await api.createPage(parentId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      showListing(created.listing);
      openPage(created.id, created.title, where);
    } catch {
      return;
    }
  }

  async function moveToTrash(id: string) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    const removed = new Set(subtreeIds(treeRef.current, id));
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const listing = await api.moveToTrash(id);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      showListing(listing);
      setSession((current) => forgetPages(current, removed));
    } catch {
      return;
    }
  }

  async function putBack(id: string) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    // The waiting edit is written before the listing is read, so that listing keeps it.
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const listing = await api.putBack(id);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      showListing(listing);
    } catch {
      return;
    }
  }

  async function deletePermanently(id: string) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    const removed = new Set([id]);
    dropPending(removed);
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const listing = await api.deletePermanently(id);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      showListing(listing);
      setSession((current) => forgetPages(current, removed));
      setBodies((current) => dropBodies(current, removed));
    } catch {
      return;
    }
  }

  async function emptyTrash(ids: readonly string[]) {
    const api = window.workspace;
    if (!api || ids.length === 0) return;
    const folder = folderEpoch.current;
    const removed = new Set(ids);
    dropPending(removed);
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const listing = await api.emptyTrash();
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      showListing(listing);
      setSession((current) => forgetPages(current, removed));
      setBodies((current) => dropBodies(current, removed));
    } catch {
      return;
    }
  }

  function onItemsChange(items: readonly DirectoryItem[]) {
    const api = window.workspace;
    if (!api) return;
    const before = treeRef.current;
    const titles = new Map<string, string>();
    collectTitles(before, titles);
    const next = nodesFromItems(items, titles);
    const move = movedPage(before, next);
    if (move === null) return;
    setTree(next);
    const request = ++treeEpoch.current;
    const folder = folderEpoch.current;
    void (async () => {
      await flushRef.current();
      if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
      try {
        const updated = await api.movePage(move);
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        showListing(updated);
      } catch {
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        setTree(before);
      }
    })();
  }

  function onDoc(id: string, doc: DocNode) {
    setBodies((current) => {
      const next = new Map(current);
      next.set(id, doc);
      return next;
    });
    scheduleBody(id, doc);
  }

  function onTitle(id: string, title: string) {
    setTree((current) => withTitle(current, id, title));
    setTrash((current) => withTrashTitle(current, id, title));
    setSession((current) => renamePage(current, id, title));
    scheduleMeta(id, { title });
  }

  const doc = activePageId === null ? undefined : bodies.get(activePageId);
  const title =
    activePageId === null
      ? ""
      : (findTitle(tree, activePageId) ?? findTrashTitle(trash, activePageId) ?? page?.title ?? "");
  const trashed = activePageId !== null && trash.some((item) => item.id === activePageId);

  return (
    <div className={styles.shell} data-shell="" data-frame="">
      <Sidebar
        tree={tree}
        onOpenFolder={openFolder}
        onCreatePage={createPage}
        onMoveToTrash={moveToTrash}
        onOpenTrash={openTrashTab}
        onOpenPage={openPage}
        onItemsChange={onItemsChange}
      />
      <div className={styles.lectern}>
        <main className={styles.main}>
          <Tabs
            tabs={tabViews(session)}
            activeId={session.activeId}
            canBack={canBack(session)}
            canForward={canForward(session)}
            onActivate={activateTab}
            onClose={closeTab}
            onBack={() => setSession((current) => back(current))}
            onForward={() => setSession((current) => forward(current))}
          />
          {session.activeId === trashTabId ? (
            <TrashList
              pages={trash}
              onOpen={openFromTrash}
              onPutBack={putBack}
              onDeletePermanently={deletePermanently}
              onEmptyTrash={emptyTrash}
            />
          ) : (
            <Page
              activeId={activePageId}
              doc={doc}
              title={title}
              trashed={trashed}
              onDoc={onDoc}
              onTitle={onTitle}
              onPutBack={putBack}
            />
          )}
        </main>
      </div>
    </div>
  );
}
