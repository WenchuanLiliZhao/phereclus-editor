/**
 * The product window. It holds the notebooks of the opened folder, the page
 * tree of the notebook in view, the tabs open in this window, and the
 * documents already read. A tab stores addresses. The trash tab lists the
 * pages moved out of one notebook.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { DirectoryItem } from "phereclus";
import {
  BODY_VERSION,
  type DocNode,
  type MetaPatch,
  type NotebookSummary,
  type PageNode,
  type TrashedPage,
  type WorkspaceListing,
} from "../contract.ts";
import { movedPage } from "./tree.ts";
import { BackForward } from "../../src/components/back-forward/index.tsx";
import { TabRow } from "../../src/components/tab-row/index.tsx";
import {
  HOME_ADDRESS,
  SETTINGS_ADDRESS,
  addressOf,
  locationOf,
  notebookAddress,
  notebookOf,
  pageAddress,
  trashAddress,
} from "./address.ts";
import { HomeView } from "./home.tsx";
import { NotebookView } from "./notebook.tsx";
import { Page } from "./page.tsx";
import {
  activateTab as activate,
  back,
  canBack,
  canForward,
  closeTab as close,
  currentEntry,
  emptySession,
  forgetPages,
  forward,
  openTrash,
  openTrashedPage,
  openWhere,
  renamePage,
  showPage,
  tabViews,
  type OpenWhere,
  type PageRef,
  type Session,
} from "./session.ts";
import { SettingsView } from "./settings.tsx";
import { Sidebar } from "./sidebar.tsx";
import { TrashList } from "./trash.tsx";
import styles from "./shell.module.scss";

const writeDelay = 400;

type PendingWrite = {
  doc?: DocNode;
  patch?: MetaPatch;
  bodyTimer?: number;
  metaTimer?: number;
};

type PendingNotebookTitle = {
  title: string;
  timer: number;
};

type NotebookListing = {
  notebookId: string;
  tree: readonly PageNode[];
  trash: readonly TrashedPage[];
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

function parentTitles(nodes: readonly PageNode[], id: string, ancestors: string[] = []): string[] | null {
  for (const node of nodes) {
    if (node.id === id) return ancestors;
    const nested = parentTitles(node.children, id, [...ancestors, node.title]);
    if (nested !== null) return nested;
  }
  return null;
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

function pageTarget(address: string): { notebookId: string; pageId: string } | null {
  const location = locationOf(address);
  if (location === null || location.kind !== "page") return null;
  return { notebookId: location.notebookId, pageId: location.pageId };
}

export function Shell() {
  const [notebooks, setNotebooks] = useState<readonly NotebookSummary[]>([]);
  const [listing, setListing] = useState<NotebookListing | null>(null);
  const [session, setSession] = useState<Session>(emptySession);
  const [bodies, setBodies] = useState<Map<string, DocNode>>(() => new Map());
  const [opening, setOpening] = useState<{ id: string; brief: string; deck: string; updated: string } | null>(null);

  const listingRef = useRef(listing);
  listingRef.current = listing;
  const activeNotebookRef = useRef<string | null>(null);
  const treeEpoch = useRef(0);
  const folderEpoch = useRef(0);
  const notebooksEpoch = useRef(0);
  const tabIds = useRef(0);
  const pendingWrites = useRef(new Map<string, PendingWrite>());
  const pendingNotebooks = useRef(new Map<string, PendingNotebookTitle>());
  const openingEpoch = useRef(0);
  const flushRef = useRef<() => Promise<void>>(async () => undefined);
  const openFolderRef = useRef<() => Promise<void>>(async () => undefined);

  const entry = currentEntry(session);
  const location = (entry === null ? null : locationOf(entry.id)) ?? { kind: "home" as const };
  const address = addressOf(location);
  const activeNotebookId = notebookOf(location);
  activeNotebookRef.current = activeNotebookId;
  const drawn = listing !== null && listing.notebookId === activeNotebookId ? listing : null;
  const activePageAddress = location.kind === "page" ? address : null;

  function allocateTabId(): string {
    tabIds.current += 1;
    return `tab-${tabIds.current}`;
  }

  function assignListing(next: NotebookListing | null) {
    listingRef.current = next;
    setListing(next);
  }

  function listingStillHere(notebookId: string): boolean {
    const active = activeNotebookRef.current;
    if (active !== null && active !== notebookId) return false;
    const current = listingRef.current;
    if (active === null && current !== null && current.notebookId !== notebookId) return false;
    return true;
  }

  function commitListing(notebookId: string, next: WorkspaceListing) {
    if (!listingStillHere(notebookId)) return;
    assignListing({ notebookId, tree: next.tree, trash: next.trash });
  }

  function discardPending() {
    for (const pending of pendingWrites.current.values()) {
      if (pending.bodyTimer !== undefined) window.clearTimeout(pending.bodyTimer);
      if (pending.metaTimer !== undefined) window.clearTimeout(pending.metaTimer);
    }
    pendingWrites.current.clear();
    for (const pending of pendingNotebooks.current.values()) {
      window.clearTimeout(pending.timer);
    }
    pendingNotebooks.current.clear();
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

  function applyNotebookUpdated(id: string, updated: string, folder: number) {
    if (folderEpoch.current !== folder) return;
    setNotebooks((current) => {
      const index = current.findIndex((notebook) => notebook.id === id);
      if (index < 0) return current;
      const notebook = current[index];
      if (notebook === undefined || notebook.updated === updated) return current;
      const next = current.slice();
      next[index] = { id: notebook.id, title: notebook.title, created: notebook.created, updated };
      return next;
    });
  }

  function flushPending(): Promise<void> {
    const api = window.workspace;
    const jobs = [...pendingWrites.current.entries()];
    pendingWrites.current.clear();
    for (const [, job] of jobs) {
      if (job.bodyTimer !== undefined) window.clearTimeout(job.bodyTimer);
      if (job.metaTimer !== undefined) window.clearTimeout(job.metaTimer);
    }
    const notebookJobs = [...pendingNotebooks.current.entries()];
    pendingNotebooks.current.clear();
    for (const [, job] of notebookJobs) window.clearTimeout(job.timer);
    if (!api || (jobs.length === 0 && notebookJobs.length === 0)) return Promise.resolve();
    const folder = folderEpoch.current;
    const writes: Promise<unknown>[] = [];
    for (const [key, job] of jobs) {
      const parsed = locationOf(key);
      if (parsed?.kind !== "page") continue;
      if (job.doc !== undefined) {
        writes.push(api.writeBody(parsed.notebookId, parsed.pageId, { version: BODY_VERSION, doc: job.doc }));
      }
      if (job.patch !== undefined) writes.push(api.updateMeta(parsed.notebookId, parsed.pageId, job.patch));
    }
    for (const [id, job] of notebookJobs) {
      writes.push(
        api.updateNotebook(id, { title: job.title }).then(
          (summary) => {
            applyNotebookUpdated(id, summary.updated, folder);
          },
          () => undefined,
        ),
      );
    }
    return Promise.all(writes).then(
      () => undefined,
      () => undefined,
    );
  }

  flushRef.current = flushPending;

  function scheduleBody(page: string, doc: DocNode) {
    const target = pageTarget(page);
    if (target === null) return;
    const existing = pendingWrites.current.get(page) ?? {};
    if (existing.bodyTimer !== undefined) window.clearTimeout(existing.bodyTimer);
    const bodyTimer = window.setTimeout(() => {
      const current = pendingWrites.current.get(page);
      if (current === undefined || current.doc === undefined) return;
      const pendingDoc = current.doc;
      if (current.patch === undefined) pendingWrites.current.delete(page);
      else pendingWrites.current.set(page, { patch: current.patch, metaTimer: current.metaTimer });
      if (!window.workspace) return;
      void window.workspace
        .writeBody(target.notebookId, target.pageId, { version: BODY_VERSION, doc: pendingDoc })
        .then(
          (meta) => {
            setOpening((currentOpening) =>
              currentOpening?.id === page ? { ...currentOpening, updated: meta.updated } : currentOpening,
            );
          },
          () => undefined,
        );
    }, writeDelay);
    pendingWrites.current.set(page, { ...existing, doc, bodyTimer });
  }

  function scheduleMeta(page: string, patch: MetaPatch) {
    const target = pageTarget(page);
    if (target === null) return;
    const existing = pendingWrites.current.get(page) ?? {};
    if (existing.metaTimer !== undefined) window.clearTimeout(existing.metaTimer);
    const metaTimer = window.setTimeout(() => {
      const current = pendingWrites.current.get(page);
      if (current === undefined || current.patch === undefined) return;
      const pendingPatch = current.patch;
      if (current.doc === undefined) pendingWrites.current.delete(page);
      else pendingWrites.current.set(page, { doc: current.doc, bodyTimer: current.bodyTimer });
      if (!window.workspace) return;
      void window.workspace.updateMeta(target.notebookId, target.pageId, pendingPatch).then(
        (meta) => {
          setOpening((currentOpening) =>
            currentOpening?.id === page ? { ...currentOpening, updated: meta.updated } : currentOpening,
          );
        },
        () => undefined,
      );
    }, writeDelay);
    pendingWrites.current.set(page, { ...existing, patch, metaTimer });
  }

  function scheduleNotebookTitle(id: string, title: string) {
    const existing = pendingNotebooks.current.get(id);
    if (existing !== undefined) window.clearTimeout(existing.timer);
    const folder = folderEpoch.current;
    const timer = window.setTimeout(() => {
      const current = pendingNotebooks.current.get(id);
      if (current === undefined || current.timer !== timer) return;
      pendingNotebooks.current.delete(id);
      const api = window.workspace;
      if (!api) return;
      void api.updateNotebook(id, { title: current.title }).then(
        (summary) => {
          applyNotebookUpdated(id, summary.updated, folder);
        },
        () => undefined,
      );
    }, writeDelay);
    pendingNotebooks.current.set(id, { title, timer });
  }

  function show(page: PageRef, where: OpenWhere) {
    const tabId = allocateTabId();
    setSession((current) => showPage(current, page, where, tabId));
  }

  function openFromTrash(page: string, title: string) {
    const tabId = allocateTabId();
    setSession((current) => openTrashedPage(current, { id: page, title }, tabId));
  }

  function closeTab(id: string) {
    setSession((current) => close(current, id));
  }

  function activateTab(id: string) {
    setSession((current) => activate(current, id));
  }

  // The cover asks for this tab or a new one. The tree is read when the notebook changes.
  function openNotebook(id: string, where: OpenWhere) {
    const title = notebooks.find((notebook) => notebook.id === id)?.title ?? "";
    show({ id: notebookAddress(id), title }, where);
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
      notebooksEpoch.current += 1;
      openingEpoch.current += 1;
      setNotebooks(next);
      assignListing(null);
      setSession(emptySession);
      setBodies(new Map());
      setOpening(null);
    } catch {
      return;
    }
  }

  openFolderRef.current = openFolder;

  async function createNotebook() {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const created = await api.createNotebook("");
      if (folderEpoch.current !== folder) return;
      notebooksEpoch.current += 1;
      setNotebooks(created.notebooks);
      const title = created.notebooks.find((notebook) => notebook.id === created.id)?.title ?? "";
      show({ id: notebookAddress(created.id), title }, "current");
    } catch {
      return;
    }
  }

  async function createPage(notebookId: string, parentId: string | null) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const created = await api.createPage(notebookId, parentId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      commitListing(notebookId, created.listing);
      show({ id: pageAddress(notebookId, created.id), title: created.title }, "current");
    } catch {
      return;
    }
  }

  function removedPages(notebookId: string, pageId: string): Set<string> {
    const removed = new Set<string>([pageAddress(notebookId, pageId)]);
    const current = listingRef.current;
    if (current?.notebookId !== notebookId) return removed;
    for (const id of subtreeIds(current.tree, pageId)) removed.add(pageAddress(notebookId, id));
    return removed;
  }

  async function moveToTrash(page: string) {
    const api = window.workspace;
    const target = pageTarget(page);
    if (!api || target === null) return;
    const folder = folderEpoch.current;
    const removed = removedPages(target.notebookId, target.pageId);
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const next = await api.moveToTrash(target.notebookId, target.pageId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      commitListing(target.notebookId, next);
      setSession((current) => forgetPages(current, removed));
    } catch {
      return;
    }
  }

  async function putBack(page: string) {
    const api = window.workspace;
    const target = pageTarget(page);
    if (!api || target === null) return;
    const folder = folderEpoch.current;
    // The waiting edit is written before the listing is read, so that listing keeps it.
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const next = await api.putBack(target.notebookId, target.pageId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      commitListing(target.notebookId, next);
    } catch {
      return;
    }
  }

  async function deletePermanently(page: string) {
    const api = window.workspace;
    const target = pageTarget(page);
    if (!api || target === null) return;
    const folder = folderEpoch.current;
    const removed = new Set([page]);
    dropPending(removed);
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const next = await api.deletePermanently(target.notebookId, target.pageId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      commitListing(target.notebookId, next);
      setSession((current) => forgetPages(current, removed));
      setBodies((current) => dropBodies(current, removed));
    } catch {
      return;
    }
  }

  async function emptyTrash(addresses: readonly string[]) {
    const api = window.workspace;
    const target = addresses.length === 0 ? null : pageTarget(addresses[0] ?? "");
    if (!api || target === null) return;
    const folder = folderEpoch.current;
    const removed = new Set(addresses);
    dropPending(removed);
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const next = await api.emptyTrash(target.notebookId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      commitListing(target.notebookId, next);
      setSession((current) => forgetPages(current, removed));
      setBodies((current) => dropBodies(current, removed));
    } catch {
      return;
    }
  }

  function onItemsChange(items: readonly DirectoryItem[]) {
    const api = window.workspace;
    const notebookId = activeNotebookRef.current;
    const currentListing = listingRef.current;
    if (!api || notebookId === null || currentListing === null || currentListing.notebookId !== notebookId) return;
    const before = currentListing.tree;
    const titles = new Map<string, string>();
    collectTitles(before, titles);
    const nextTree = nodesFromItems(items, titles);
    const move = movedPage(before, nextTree);
    if (move === null) return;
    const trash = currentListing.trash;
    assignListing({ notebookId, tree: nextTree, trash });
    const request = ++treeEpoch.current;
    const folder = folderEpoch.current;
    void (async () => {
      await flushRef.current();
      if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
      try {
        const updated = await api.movePage(notebookId, move);
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        commitListing(notebookId, updated);
      } catch {
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        if (!listingStillHere(notebookId)) return;
        const latest = listingRef.current;
        assignListing({
          notebookId,
          tree: before,
          trash: latest?.notebookId === notebookId ? latest.trash : trash,
        });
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
    const target = pageTarget(id);
    if (target !== null) {
      const current = listingRef.current;
      if (current !== null && current.notebookId === target.notebookId) {
        const tree = withTitle(current.tree, target.pageId, title);
        const nextTrash = withTrashTitle(current.trash, target.pageId, title);
        if (tree !== current.tree || nextTrash !== current.trash) {
          assignListing({ notebookId: current.notebookId, tree, trash: nextTrash });
        }
      }
    }
    setSession((current) => renamePage(current, id, title));
    scheduleMeta(id, { title });
  }

  // The list and the tab take the title at once. The reply keeps that title and replaces updated.
  function onNotebookTitle(notebookId: string, title: string) {
    setNotebooks((current) => {
      const index = current.findIndex((notebook) => notebook.id === notebookId);
      if (index < 0) return current;
      const notebook = current[index];
      if (notebook === undefined || notebook.title === title) return current;
      const next = current.slice();
      next[index] = { id: notebook.id, title, created: notebook.created, updated: notebook.updated };
      return next;
    });
    setSession((current) => renamePage(current, notebookAddress(notebookId), title));
    scheduleNotebookTitle(notebookId, title);
  }

  function onDeck(id: string, deck: string) {
    openingEpoch.current += 1;
    setOpening((current) => ({
      id,
      brief: current?.id === id ? current.brief : "",
      deck,
      updated: current?.id === id ? current.updated : "",
    }));
    scheduleMeta(id, { deck });
  }

  useEffect(() => {
    console.info(`[address] ${address}`);
  }, [address]);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    return api.onOpenFolderRequest(() => {
      void openFolderRef.current();
    });
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    const epoch = notebooksEpoch.current;
    let cancelled = false;
    void api.listNotebooks().then(
      (next) => {
        if (cancelled || folderEpoch.current !== folder || notebooksEpoch.current !== epoch) return;
        setNotebooks(next);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const notebookId = activeNotebookId;
    const api = window.workspace;
    if (notebookId === null || !api) return;
    if (listingRef.current?.notebookId === notebookId) return;
    let cancelled = false;
    // A reply that started before a move, or before the folder changed, is dropped.
    // When that move belonged to another notebook, this listing is still missing, so the read starts again.
    const load = () => {
      const epoch = treeEpoch.current;
      const folder = folderEpoch.current;
      void api.listTree(notebookId).then(
        (next) => {
          if (cancelled || folderEpoch.current !== folder) return;
          if (treeEpoch.current !== epoch) {
            if (listingRef.current?.notebookId !== notebookId) load();
            return;
          }
          assignListing({ notebookId, tree: next.tree, trash: next.trash });
        },
        () => undefined,
      );
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [activeNotebookId]);

  useEffect(() => {
    return () => {
      void flushRef.current();
    };
  }, [address]);

  useEffect(() => {
    const id = activePageAddress;
    const api = window.workspace;
    if (id === null || !api) {
      setOpening(null);
      return;
    }
    const target = pageTarget(id);
    if (target === null) {
      setOpening(null);
      return;
    }
    const request = ++openingEpoch.current;
    const folder = folderEpoch.current;
    void api.readMeta(target.notebookId, target.pageId).then(
      (meta) => {
        if (openingEpoch.current !== request || folderEpoch.current !== folder) return;
        setOpening({ id, brief: meta.brief, deck: meta.deck, updated: meta.updated });
      },
      () => undefined,
    );
  }, [activePageAddress]);

  useEffect(() => {
    const id = activePageAddress;
    const api = window.workspace;
    if (id === null || !api) return;
    if (bodies.has(id)) return;
    const target = pageTarget(id);
    if (target === null) return;
    const epoch = folderEpoch.current;
    void api.readBody(target.notebookId, target.pageId).then(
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
  }, [activePageAddress, bodies]);

  const doc = activePageAddress === null ? undefined : bodies.get(activePageAddress);
  const title =
    location.kind !== "page"
      ? ""
      : (findTitle(drawn?.tree ?? [], location.pageId) ??
        findTrashTitle(drawn?.trash ?? [], location.pageId) ??
        entry?.title ??
        "");
  const trashed =
    location.kind === "page" && (drawn?.trash.some((item) => item.id === location.pageId) ?? false);
  const pageOpening = opening?.id === activePageAddress ? opening : null;
  const parents = location.kind === "page" ? (parentTitles(drawn?.tree ?? [], location.pageId) ?? []) : [];
  const notebookSummary =
    activeNotebookId === null ? undefined : notebooks.find((notebook) => notebook.id === activeNotebookId);

  let column: ReactNode;
  if (location.kind === "home") {
    column = (
      <HomeView
        notebooks={notebooks}
        onOpen={(id, where) => {
          openNotebook(id, where);
        }}
        onCreate={() => {
          void createNotebook();
        }}
      />
    );
  } else if (location.kind === "settings") {
    column = <SettingsView />;
  } else if (location.kind === "trash") {
    const notebookId = location.notebookId;
    column = (
      <TrashList
        key={notebookId}
        pages={drawn?.trash ?? []}
        onOpen={(id, pageTitle) => openFromTrash(pageAddress(notebookId, id), pageTitle)}
        onPutBack={(id) => void putBack(pageAddress(notebookId, id))}
        onDeletePermanently={(id) => void deletePermanently(pageAddress(notebookId, id))}
        onEmptyTrash={(ids) => void emptyTrash(ids.map((id) => pageAddress(notebookId, id)))}
      />
    );
  } else if (location.kind === "notebook") {
    const notebookId = location.notebookId;
    column = (
      <NotebookView
        notebookId={notebookId}
        title={notebookSummary?.title ?? ""}
        updated={notebookSummary?.updated ?? ""}
        onTitle={onNotebookTitle}
        onCreatePage={(id) => {
          void createPage(id, null);
        }}
      />
    );
  } else {
    column = (
      <Page
        activeId={address}
        doc={doc}
        title={title}
        deck={pageOpening?.deck ?? ""}
        updated={pageOpening?.updated ?? ""}
        notebookTitle={notebookSummary?.title ?? ""}
        parents={parents}
        trashed={trashed}
        onDoc={onDoc}
        onTitle={onTitle}
        onDeck={onDeck}
        onPutBack={putBack}
      />
    );
  }

  return (
    <div className={styles.shell} data-shell="" data-frame="">
      <Sidebar
        notebookId={activeNotebookId}
        title={notebookSummary?.title ?? ""}
        tree={drawn?.tree ?? []}
        currentPageId={location.kind === "page" ? location.pageId : null}
        onOpenHome={(event) => show({ id: HOME_ADDRESS, title: "Home" }, openWhere(event))}
        onOpenSettings={(event) => show({ id: SETTINGS_ADDRESS, title: "Settings" }, openWhere(event))}
        onOpenNotebook={(event) => {
          if (activeNotebookId === null) return;
          show(
            { id: notebookAddress(activeNotebookId), title: notebookSummary?.title ?? "" },
            openWhere(event),
          );
        }}
        onOpenPage={(pageId, pageTitle, where) => {
          if (activeNotebookId === null) return;
          show({ id: pageAddress(activeNotebookId, pageId), title: pageTitle }, where);
        }}
        onCreatePage={(parentId) => {
          if (activeNotebookId === null) return;
          void createPage(activeNotebookId, parentId);
        }}
        onMoveToTrash={(pageId) => {
          if (activeNotebookId === null) return;
          void moveToTrash(pageAddress(activeNotebookId, pageId));
        }}
        onOpenTrash={() => {
          if (activeNotebookId === null) return;
          setSession((current) => openTrash(current, { id: trashAddress(activeNotebookId), title: "Trash" }));
        }}
        onItemsChange={onItemsChange}
      />
      <div className={styles.lectern}>
        <main className={styles.main}>
          <div className={styles.row}>
            <BackForward
              canBack={canBack(session)}
              canForward={canForward(session)}
              onBack={() => setSession((current) => back(current))}
              onForward={() => setSession((current) => forward(current))}
            />
            <TabRow
              tabs={tabViews(session)}
              activeId={session.activeId}
              label="Open pages"
              onActivate={activateTab}
              onClose={closeTab}
            />
          </div>
          {column}
        </main>
      </div>
    </div>
  );
}
