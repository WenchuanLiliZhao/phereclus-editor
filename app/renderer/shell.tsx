/**
 * The product window. It holds the notebooks of the opened folder, the page
 * tree of the notebook in view, the tabs open in this window, and the
 * documents and introductions already read. A tab stores addresses.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { Button, type ButtonProps } from "../../src/components/button";
import { Dropdown } from "../../src/components/dropdown";
import type { DirectoryItem } from "../../src/components/directory";
import {
  BODY_VERSION,
  STALE_FILE,
  UNTITLED_TITLE,
  type CreateWorkspaceResult,
  type DiskNotice,
  type OpenWorkspaceResult,
  type PresetReport,
  type RecentWorkspace,
  type DeckValue,
  type DocNode,
  type MetaPatch,
  type NotebookPatch,
  type AssetSummary,
  type NotebookSummary,
  type OpenApps,
  type PageNode,
  type ReadingTab,
  type WorkspaceApi,
  type WorkspaceInfo,
  type WorkspaceListing,
  type WorkspaceSettings,
  type WorkspaceSettingsPatch,
} from "../contract.ts";
import { emptyDocument } from "../../src/document/node.ts";
import {
  abandonPendingEdit,
  commitPendingEdit,
  setFormulaMacros,
  statementDoc,
  statementOccurrences,
  upgradeFigures,
  upgradeStatements,
  type ReferenceAim,
  type ReferencePreview,
} from "../../src/engines/tiptap/index.ts";
import {
  defaultNumbering,
  defaultStatementNumbering,
  numberStatements,
  numberTree,
  styleOf,
  type BookStyle,
  type NumberingSettings,
  type NumberNode,
  type ExtraStatementCounter,
  type StatementNumbering,
  type StatementOccurrence,
} from "../../src/numbering/index.ts";
import { bindListLabels } from "../../src/notation/lists.ts";
import {
  bindCustomLabels,
  bindFormLabels,
  bindStatementWords,
  defaultNotation,
  macroPreface,
  statementKindSet,
  type NotebookNotation,
} from "../../src/notation/notation.ts";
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
  notebookSettingsAddress,
  pageAddress,
} from "./address.ts";
import { Callout } from "../../src/components/callout/index.tsx";
import { CreateWorkspaceView } from "./create-workspace.tsx";
import { PresetsBar } from "./presets-bar.tsx";
import { copyText } from "./clipboard.ts";
import { DeleteNotebookDialog } from "./delete-notebook.tsx";
import { DeletePageDialog } from "./delete-page.tsx";
import { HomeView } from "./home.tsx";
import { openMenu } from "./open-in.tsx";
import { NotebookSettingsView } from "./notebook-settings.tsx";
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
  forgetMissingNotebooks,
  forgetMissingPages,
  forgetNotebook,
  forgetPages,
  forward,
  openWhere,
  renamePage,
  reorderTabs,
  showPage,
  tabViews,
  type OpenWhere,
  type PageRef,
  type Session,
} from "./session.ts";
import { statementDestination } from "./open-statement.ts";
import { rowOf, sessionOfTabs } from "./reading-tabs.ts";
import { readWindowSession, tabCounter, writeWindowSession } from "./window-session.ts";
import { notebookPageTargets, notebookTargets, type PageTargets, type StatementTargets } from "./targets.ts";
import { SettingsView } from "./settings.tsx";
import { Sidebar } from "./sidebar.tsx";
import styles from "./shell.module.scss";
import warning from "./warning.module.scss";

const writeDelay = 400;

type PendingWrite = {
  doc?: DocNode;
  patch?: MetaPatch;
  bodyTimer?: number;
  metaTimer?: number;
};

type PendingNotebook = {
  title?: string;
  numbering?: NumberingSettings;
  statements?: StatementNumbering;
  notation?: NotebookNotation;
  timer: number;
};

type PendingIntro = {
  doc: DocNode;
  timer: number;
};

type PendingLibrary = {
  statements?: StatementNumbering;
  notation?: NotebookNotation;
  timer: number;
};

type NotebookListing = {
  notebookId: string;
  tree: readonly PageNode[];
};

function collectTitles(nodes: readonly PageNode[], titles: Map<string, string>) {
  for (const node of nodes) {
    titles.set(node.id, node.title);
    collectTitles(node.children, titles);
  }
}

/** The title of each stored tab. Null means that place is no longer in the folder. */
async function titlesOfRow(
  api: WorkspaceApi,
  tabs: readonly ReadingTab[],
  notebooks: readonly NotebookSummary[],
): Promise<readonly (string | null)[]> {
  const trees = new Map<string, WorkspaceListing | null>();
  for (const tab of tabs) {
    if (tab.kind !== "page" || trees.has(tab.notebookId)) continue;
    trees.set(tab.notebookId, await api.listTree(tab.notebookId).catch(() => null));
  }
  const known = new Map(notebooks.map((notebook) => [notebook.id, notebook.title]));
  return tabs.map((tab) => {
    switch (tab.kind) {
      case "home":
        return "Home";
      case "settings":
        return "Settings";
      case "notebook":
        return known.get(tab.notebookId) ?? null;
      case "notebookSettings":
        return known.has(tab.notebookId) ? "Settings" : null;
      case "page": {
        const listing = trees.get(tab.notebookId);
        if (listing === null || listing === undefined) return null;
        return titleInTree(listing.tree, tab.pageId);
      }
    }
  });
}

function titleInTree(nodes: readonly PageNode[], id: string): string | null {
  for (const node of nodes) {
    if (node.id === id) return node.title;
    const nested = titleInTree(node.children, id);
    if (nested !== null) return nested;
  }
  return null;
}

function pageIdsOf(listing: WorkspaceListing): Set<string> {
  const ids = new Set<string>();
  const walk = (nodes: readonly PageNode[]) => {
    for (const node of nodes) {
      ids.add(node.id);
      walk(node.children);
    }
  };
  walk(listing.tree);
  return ids;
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

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function isStaleError(error: unknown): boolean {
  return error instanceof Error && error.message.includes(STALE_FILE);
}

function bumpRevision(current: Map<string, number>, key: string): Map<string, number> {
  const next = new Map(current);
  next.set(key, (next.get(key) ?? 0) + 1);
  return next;
}

function findTitle(nodes: readonly PageNode[], id: string): string | undefined {
  for (const node of nodes) {
    if (node.id === id) return node.title;
    const nested = findTitle(node.children, id);
    if (nested !== undefined) return nested;
  }
  return undefined;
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

function notebookPatch(pending: {
  title?: string;
  numbering?: NumberingSettings;
  statements?: StatementNumbering;
  notation?: NotebookNotation;
}): NotebookPatch | null {
  const patch: NotebookPatch = {};
  if (pending.title !== undefined) patch.title = pending.title;
  if (pending.numbering !== undefined) patch.numbering = pending.numbering;
  if (pending.statements !== undefined) patch.statements = pending.statements;
  if (pending.notation !== undefined) patch.notation = pending.notation;
  if (
    patch.title === undefined &&
    patch.numbering === undefined &&
    patch.statements === undefined &&
    patch.notation === undefined
  ) {
    return null;
  }
  return patch;
}

const noStatementNumbers: ReadonlyMap<string, string> = new Map();
const noStatementTargets: StatementTargets = new Map();
const noPageTargets: PageTargets = new Map();

function numberNodes(nodes: readonly PageNode[]): NumberNode[] {
  return nodes.map((node) => ({ id: node.id, children: numberNodes(node.children) }));
}

function sidebarAddresses(notebookId: string, nodes: readonly PageNode[]): string[] {
  const addresses: string[] = [];
  const walk = (pages: readonly PageNode[]) => {
    for (const page of pages) {
      addresses.push(pageAddress(notebookId, page.id));
      walk(page.children);
    }
  };
  walk(nodes);
  return addresses;
}

function bookOccurrences(
  notebookId: string,
  nodes: readonly PageNode[],
  docs: ReadonlyMap<string, DocNode>,
  chain: readonly string[],
  allowed: ReadonlySet<string>,
): StatementOccurrence[] {
  const found: StatementOccurrence[] = [];
  for (const node of nodes) {
    const next = [...chain, node.id];
    const doc = docs.get(pageAddress(notebookId, node.id));
    if (doc !== undefined) {
      for (const mark of statementOccurrences(upgradeStatements(doc), allowed)) {
        found.push({ id: mark.id, kind: mark.kind, pageId: node.id, chain: next });
      }
    }
    found.push(...bookOccurrences(notebookId, node.children, docs, next, allowed));
  }
  return found;
}

function spellStatements(
  occurrences: readonly StatementOccurrence[],
  roots: readonly NumberNode[],
  settings: StatementNumbering,
  style: BookStyle,
  numbering: NumberingSettings,
  extras: readonly ExtraStatementCounter[] = [],
): ReadonlyMap<string, string> {
  const format = styleOf(style).formatStatementNumber;
  const spelled = new Map<string, string>();
  for (const [id, number] of numberStatements(occurrences, roots, settings, numbering, extras)) {
    spelled.set(id, format(number));
  }
  return spelled;
}

function pageNumbers(tree: readonly PageNode[], numbering: NumberingSettings, style: BookStyle): Map<string, string> {
  const format = styleOf(style).formatNumber;
  const numbers = new Map<string, string>();
  for (const [id, number] of numberTree(tree, numbering)) {
    numbers.set(id, number === null ? "" : format(number, numbering.join));
  }
  return numbers;
}

export function Shell() {
  const [notebooks, setNotebooks] = useState<readonly NotebookSummary[]>([]);
  const [assets, setAssets] = useState<readonly AssetSummary[]>([]);
  const [openApps, setOpenApps] = useState<OpenApps | null>(null);
  // Undefined until the shell answers. Null when no workspace is open.
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [presets, setPresets] = useState<PresetReport | null>(null);
  const [updatingPresets, setUpdatingPresets] = useState(false);
  const [folderNotice, setFolderNotice] = useState<string | null>(null);
  const [recent, setRecent] = useState<readonly RecentWorkspace[]>([]);
  const [library, setLibrary] = useState<WorkspaceSettings>(() => ({
    statements: defaultStatementNumbering(),
    notation: defaultNotation(),
  }));
  const [listing, setListing] = useState<NotebookListing | null>(null);
  const [session, setSession] = useState<Session>(() => readWindowSession(window.sessionStorage));
  const [collapsedByNotebook, setCollapsedByNotebook] = useState<Readonly<Record<string, readonly string[]>>>({});
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const restoredFor = useRef<number | null>(null);
  const tabsArmed = useRef<number | null>(null);
  const rememberedTabs = useRef<string | null>(null);
  const rememberedPage = useRef<string | null>(null);
  const outlineTouched = useRef(false);
  const [bodies, setBodies] = useState<Map<string, DocNode>>(() => new Map());
  const [intros, setIntros] = useState<Map<string, DocNode>>(() => new Map());
  const [bodyRevision, setBodyRevision] = useState<Map<string, number>>(() => new Map());
  const [deckRevision, setDeckRevision] = useState<Map<string, number>>(() => new Map());
  const [introRevision, setIntroRevision] = useState<Map<string, number>>(() => new Map());
  const [figureStamp, setFigureStamp] = useState<Map<string, number>>(() => new Map());
  const [opening, setOpening] = useState<{ id: string; brief: string; deck: DeckValue; updated: string } | null>(null);
  const [revealTarget, setRevealTarget] = useState<{ id: string; address: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ address: string; title: string } | null>(null);
  const [pendingNotebook, setPendingNotebook] = useState<{ id: string; title: string } | null>(null);

  const listingRef = useRef(listing);
  listingRef.current = listing;
  const bodiesRef = useRef(bodies);
  bodiesRef.current = bodies;
  const introsRef = useRef(intros);
  introsRef.current = intros;
  const notebooksRef = useRef(notebooks);
  notebooksRef.current = notebooks;
  const libraryRef = useRef(library);
  libraryRef.current = library;
  const openingRef = useRef(opening);
  openingRef.current = opening;
  const applyDiskRef = useRef<(notices: readonly DiskNotice[]) => void>(() => undefined);
  const activeNotebookRef = useRef<string | null>(null);
  const treeEpoch = useRef(0);
  const folderEpoch = useRef(0);
  const notebooksEpoch = useRef(0);
  const tabIds = useRef(tabCounter(session));
  const pendingWrites = useRef(new Map<string, PendingWrite>());
  const requestedBodies = useRef(new Map<string, number>());
  const requestedEpoch = useRef(-1);
  const requestedTicket = useRef(0);
  const pendingNotebooks = useRef(new Map<string, PendingNotebook>());
  const pendingIntros = useRef(new Map<string, PendingIntro>());
  const pendingLibrary = useRef<PendingLibrary | null>(null);
  const notebookWrites = useRef(new Map<string, Promise<void>>());
  const openingEpoch = useRef(0);
  const flushRef = useRef<(keep?: boolean) => Promise<void>>(async () => undefined);
  const openWorkspaceRef = useRef<() => Promise<string | null>>(async () => null);
  const openRecentRef = useRef<(index: number) => Promise<string | null>>(async () => null);
  const entry = currentEntry(session);
  const location = (entry === null ? null : locationOf(entry.id)) ?? { kind: "home" as const };
  const address = addressOf(location);
  const activeNotebookId = notebookOf(location);
  activeNotebookRef.current = activeNotebookId;
  const coverNotebookId = location.kind === "notebook" ? location.notebookId : null;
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
    assignListing({ notebookId, tree: next.tree });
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
    for (const pending of pendingIntros.current.values()) window.clearTimeout(pending.timer);
    pendingIntros.current.clear();
    if (pendingLibrary.current !== null) window.clearTimeout(pendingLibrary.current.timer);
    pendingLibrary.current = null;
  }

  function applyNotebookUpdated(id: string, updated: string, folder: number) {
    if (folderEpoch.current !== folder) return;
    setNotebooks((current) => {
      const index = current.findIndex((notebook) => notebook.id === id);
      if (index < 0) return current;
      const notebook = current[index];
      if (notebook === undefined || notebook.updated === updated) return current;
      const next = current.slice();
      next[index] = { ...notebook, updated };
      return next;
    });
  }

  function enqueueNotebookWrite(id: string, write: () => Promise<unknown>): Promise<void> {
    const previous = notebookWrites.current.get(id) ?? Promise.resolve();
    const next = previous.then(write, write).then(
      () => undefined,
      () => undefined,
    );
    notebookWrites.current.set(id, next);
    return next;
  }

  // The introduction and the metadata both rewrite the notebook file.
  // Writes for one notebook run in order, so a later write keeps what an earlier one stored.
  function saveNotebook(id: string, patch: NotebookPatch, folder: number): Promise<void> {
    return enqueueNotebookWrite(id, () => {
      const api = window.workspace;
      if (!api) return Promise.resolve();
      return api.updateNotebook(id, patch).then(
        (summary) => {
          applyNotebookUpdated(id, summary.updated, folder);
        },
        (error: unknown) => {
          if (isStaleError(error)) void applyDiskRef.current([{ kind: "notebook", notebookId: id }]);
        },
      );
    });
  }

  function saveIntro(id: string, doc: DocNode, folder: number): Promise<void> {
    return enqueueNotebookWrite(id, () => {
      const api = window.workspace;
      if (!api) return Promise.resolve();
      return api.writeIntro(id, { version: BODY_VERSION, doc }).then(
        (summary) => {
          applyNotebookUpdated(id, summary.updated, folder);
        },
        (error: unknown) => {
          if (isStaleError(error)) void applyDiskRef.current([{ kind: "intro", notebookId: id }]);
        },
      );
    });
  }

  function flushPending(keep = true): Promise<void> {
    // An open formula or statement name is stored in the document before a waiting introduction is taken.
    if (keep) commitPendingEdit();
    else abandonPendingEdit();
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
    const introJobs = [...pendingIntros.current.entries()];
    pendingIntros.current.clear();
    for (const [, job] of introJobs) window.clearTimeout(job.timer);
    const libraryJob = pendingLibrary.current;
    pendingLibrary.current = null;
    if (libraryJob !== null) window.clearTimeout(libraryJob.timer);
    if (!api || (jobs.length === 0 && notebookJobs.length === 0 && introJobs.length === 0 && libraryJob === null)) {
      return Promise.resolve();
    }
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
      const patch = notebookPatch(job);
      if (patch !== null) writes.push(saveNotebook(id, patch, folder));
    }
    for (const [id, job] of introJobs) writes.push(saveIntro(id, job.doc, folder));
    if (libraryJob !== null) {
      const patch = libraryPatch(libraryJob);
      if (patch !== null) writes.push(saveLibrary(patch));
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
          (error: unknown) => {
            if (isStaleError(error)) {
              void applyDiskRef.current([{ kind: "page", notebookId: target.notebookId, pageId: target.pageId }]);
            }
          },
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
        (error: unknown) => {
          if (isStaleError(error)) {
            void applyDiskRef.current([{ kind: "page", notebookId: target.notebookId, pageId: target.pageId }]);
          }
        },
      );
    }, writeDelay);
    pendingWrites.current.set(page, { ...existing, patch, metaTimer });
  }

  // A waiting title, numbering, and statement setting share one patch, so none of those writes replaces another.
  function scheduleNotebook(id: string, patch: NotebookPatch) {
    const existing = pendingNotebooks.current.get(id);
    if (existing !== undefined) window.clearTimeout(existing.timer);
    const folder = folderEpoch.current;
    const timer = window.setTimeout(() => {
      const current = pendingNotebooks.current.get(id);
      if (current === undefined || current.timer !== timer) return;
      pendingNotebooks.current.delete(id);
      const next = notebookPatch(current);
      if (next === null) return;
      void saveNotebook(id, next, folder);
    }, writeDelay);
    const summary = notebooks.find((notebook) => notebook.id === id);
    const statements =
      patch.statements !== undefined
        ? patch.statements
        : existing?.statements !== undefined
          ? existing.statements
          : summary?.statements;
    const notation =
      patch.notation !== undefined
        ? patch.notation
        : existing?.notation !== undefined
          ? existing.notation
          : summary?.notation;
    pendingNotebooks.current.set(id, {
      title: patch.title !== undefined ? patch.title : existing?.title,
      numbering: patch.numbering !== undefined ? patch.numbering : existing?.numbering,
      statements,
      notation,
      timer,
    });
  }

  function scheduleNotebookTitle(id: string, title: string) {
    scheduleNotebook(id, { title });
  }

  // The introduction waits the same delay as a page body. The reply replaces the notebook's updated instant.
  function scheduleIntro(id: string, doc: DocNode) {
    const existing = pendingIntros.current.get(id);
    if (existing !== undefined) window.clearTimeout(existing.timer);
    const folder = folderEpoch.current;
    const timer = window.setTimeout(() => {
      const current = pendingIntros.current.get(id);
      if (current === undefined || current.timer !== timer) return;
      pendingIntros.current.delete(id);
      void saveIntro(id, current.doc, folder);
    }, writeDelay);
    pendingIntros.current.set(id, { doc, timer });
  }

  // The summary takes the numbering at once, so the sidebar can show it before the write returns.
  function applyNumbering(id: string, numbering: NumberingSettings) {
    setNotebooks((current) => {
      const index = current.findIndex((notebook) => notebook.id === id);
      if (index < 0) return current;
      const notebook = current[index];
      if (notebook === undefined || notebook.numbering === numbering) return current;
      const next = current.slice();
      next[index] = { ...notebook, numbering };
      return next;
    });
    scheduleNotebook(id, { numbering });
  }

  function libraryPatch(pending: PendingLibrary): WorkspaceSettingsPatch | null {
    const patch: WorkspaceSettingsPatch = {};
    if (pending.statements !== undefined) patch.statements = pending.statements;
    if (pending.notation !== undefined) patch.notation = pending.notation;
    if (patch.statements === undefined && patch.notation === undefined) return null;
    return patch;
  }

  function saveLibrary(patch: WorkspaceSettingsPatch): Promise<void> {
    const api = window.workspace;
    if (!api) return Promise.resolve();
    return api.updateSettings(patch).then(
      () => undefined,
      (error: unknown) => {
        if (isStaleError(error)) void applyDiskRef.current([{ kind: "settings" }]);
      },
    );
  }

  // The window takes the workspace value at once, so every notebook can show it before the write returns.
  function scheduleLibrary(patch: WorkspaceSettingsPatch) {
    const existing = pendingLibrary.current;
    if (existing !== null) window.clearTimeout(existing.timer);
    const folder = folderEpoch.current;
    const timer = window.setTimeout(() => {
      if (folderEpoch.current !== folder) {
        if (pendingLibrary.current?.timer === timer) pendingLibrary.current = null;
        return;
      }
      const current = pendingLibrary.current;
      if (current === null || current.timer !== timer) return;
      pendingLibrary.current = null;
      const next = libraryPatch(current);
      if (next === null) return;
      void saveLibrary(next);
    }, writeDelay);
    pendingLibrary.current = {
      statements: patch.statements !== undefined ? patch.statements : existing?.statements,
      notation: patch.notation !== undefined ? patch.notation : existing?.notation,
      timer,
    };
  }

  function openInChosenApp(target: "asset" | "workspace", appId: string, open: () => Promise<void>) {
    const api = window.workspace;
    if (!api) return;
    setOpenApps((current) => (current === null ? current : { ...current, [target]: appId }));
    void open().then(
      () => undefined,
      () => {
        void api.listOpenApps().then(
          (menu) => setOpenApps(menu),
          () => undefined,
        );
      },
    );
  }

  function applyLibrary(patch: WorkspaceSettingsPatch) {
    setLibrary((current) => ({
      statements: patch.statements ?? current.statements,
      notation: patch.notation ?? current.notation,
    }));
    scheduleLibrary(patch);
  }

  function show(page: PageRef, where: OpenWhere) {
    const tabId = allocateTabId();
    setSession((current) => showPage(current, page, where, tabId));
  }

  function closeTab(id: string) {
    setSession((current) => close(current, id));
  }

  function activateTab(id: string) {
    setSession((current) => activate(current, id));
  }

  function reorderTab(id: string, toIndex: number) {
    setSession((current) => reorderTabs(current, id, toIndex));
  }

  // The cover asks for this tab or a new one. The tree is read when the notebook changes.
  function openNotebook(id: string, where: OpenWhere) {
    const title = notebooks.find((notebook) => notebook.id === id)?.title ?? "";
    show({ id: notebookAddress(id), title }, where);
  }

  function openNotebookSettings(notebookId: string) {
    show({ id: notebookSettingsAddress(notebookId), title: "Settings" }, "current");
  }

  function armTabs(epoch: number) {
    if (folderEpoch.current !== epoch) return;
    tabsArmed.current = epoch;
  }

  // One folder is restored once. A session that already has tabs is kept, which is a refresh.
  // An empty session opens the stored tabs, in their order.
  // When that record has no tabs, it opens the page last read, or the notebook when that page is gone, or Home.
  async function restoreReading(epoch: number, notebooks: readonly NotebookSummary[]) {
    if (restoredFor.current === epoch) return;
    restoredFor.current = epoch;
    outlineTouched.current = false;
    const api = window.workspace;
    if (!api) return;
    const reading = await api.readReading();
    if (folderEpoch.current !== epoch) return;
    if (reading !== null && !outlineTouched.current) setCollapsedByNotebook(reading.collapsed);
    if (sessionRef.current.tabs.length > 0) {
      const shown = currentEntry(sessionRef.current);
      const parsed = shown === null ? null : locationOf(shown.id);
      if (shown !== null && parsed !== null && parsed.kind === "page") {
        rememberedPage.current = shown.id;
        void api.rememberPage(parsed.notebookId, parsed.pageId);
      }
      armTabs(epoch);
      return;
    }
    // A row the reader closed stays closed. A row that names nothing left falls through to the page.
    if (reading !== null && reading.tabs !== null && reading.tabs.length > 0) {
      const stored = reading.tabs;
      const titles = await titlesOfRow(api, stored, notebooks);
      if (folderEpoch.current !== epoch) return;
      if (sessionRef.current.tabs.length > 0) {
        armTabs(epoch);
        return;
      }
      const restored = sessionOfTabs(stored, reading.active, (tab) => {
        const index = stored.indexOf(tab);
        return index < 0 ? null : (titles[index] ?? null);
      });
      if (restored !== null) {
        tabIds.current = tabCounter(restored);
        sessionRef.current = restored;
        setSession(restored);
        const shown = currentEntry(restored);
        const parsed = shown === null ? null : locationOf(shown.id);
        if (shown !== null && parsed !== null && parsed.kind === "page") rememberedPage.current = shown.id;
        armTabs(epoch);
        return;
      }
    }
    if (reading !== null && reading.tabs !== null && reading.tabs.length === 0) {
      armTabs(epoch);
      return;
    }
    if (reading === null || reading.notebookId === null) {
      armTabs(epoch);
      return;
    }
    const notebook = notebooks.find((item) => item.id === reading.notebookId);
    if (notebook === undefined) {
      armTabs(epoch);
      return;
    }
    let pageTitle: string | null = null;
    if (reading.pageId !== null) {
      const listing = await api.listTree(reading.notebookId).catch(() => null);
      if (folderEpoch.current !== epoch) return;
      if (sessionRef.current.tabs.length > 0) {
        armTabs(epoch);
        return;
      }
      pageTitle = listing === null ? null : titleInTree(listing.tree, reading.pageId);
    }
    if (folderEpoch.current !== epoch) return;
    if (sessionRef.current.tabs.length > 0) {
      armTabs(epoch);
      return;
    }
    if (reading.pageId !== null && pageTitle !== null) {
      show({ id: pageAddress(reading.notebookId, reading.pageId), title: pageTitle }, "current");
      armTabs(epoch);
      return;
    }
    show({ id: notebookAddress(notebook.id), title: notebook.title }, "current");
    armTabs(epoch);
  }

  function onCollapsedChange(ids: readonly string[]) {
    if (activeNotebookId === null) return;
    outlineTouched.current = true;
    const notebookId = activeNotebookId;
    setCollapsedByNotebook((current) => ({ ...current, [notebookId]: ids }));
    void window.workspace?.rememberCollapsed(notebookId, ids);
  }

  // A new workspace replaces the one this window held, and the files Phereclus owns are read again.
  function adoptWorkspace(next: WorkspaceInfo, nextNotebooks: readonly NotebookSummary[]) {
    discardPending();
    treeEpoch.current += 1;
    folderEpoch.current += 1;
    notebooksEpoch.current += 1;
    openingEpoch.current += 1;
    setWorkspace(next);
    setCreating(false);
    setFolderNotice(null);
    setNotebooks(nextNotebooks);
    setAssets([]);
    setOpenApps(null);
    assignListing(null);
    setSession(emptySession);
    sessionRef.current = emptySession;
    rememberedPage.current = null;
    rememberedTabs.current = null;
    tabsArmed.current = null;
    outlineTouched.current = false;
    setCollapsedByNotebook({});
    setBodies(new Map());
    setIntros(new Map());
    setBodyRevision(new Map());
    setDeckRevision(new Map());
    setIntroRevision(new Map());
    setFigureStamp(new Map());
    setOpening(null);
    const folder = folderEpoch.current;
    const api = window.workspace;
    if (!api) return;
    void restoreReading(folder, nextNotebooks);
    void api.listAssets().then(
      (next) => {
        if (folderEpoch.current === folder) setAssets(next);
      },
      () => undefined,
    );
    void api.listOpenApps().then(
      (menu) => {
        if (folderEpoch.current === folder) setOpenApps(menu);
      },
      () => undefined,
    );
    void api.readSettings().then(
      (settings) => {
        if (folderEpoch.current === folder) setLibrary(settings);
      },
      () => {
        if (folderEpoch.current === folder) {
          setLibrary({ statements: defaultStatementNumbering(), notation: defaultNotation() });
        }
      },
    );
    void api.readPresets().then(
      (report) => {
        if (folderEpoch.current === folder) setPresets(report);
      },
      () => {
        if (folderEpoch.current === folder) setPresets(null);
      },
    );
  }

  // A refusal returns its sentence. A created workspace replaces the one this window held.
  async function createWorkspace(title: string): Promise<string | null> {
    const api = window.workspace;
    if (!api) return null;
    await flushRef.current();
    let result: CreateWorkspaceResult;
    try {
      result = await api.createWorkspace(title);
    } catch {
      return "The workspace could not be created.";
    }
    if (result.status === "cancelled") return null;
    if (result.status === "refused") return result.reason;
    adoptWorkspace(result.workspace, result.notebooks);
    return null;
  }

  function opened(result: OpenWorkspaceResult): string | null {
    if (result.status === "cancelled") return null;
    if (result.status === "refused") {
      setFolderNotice(result.reason);
      return result.reason;
    }
    adoptWorkspace(result.workspace, result.notebooks);
    return null;
  }

  // A refusal returns its sentence. An opened folder replaces the one this window held.
  async function openWorkspace(): Promise<string | null> {
    const api = window.workspace;
    if (!api) return null;
    await flushRef.current();
    try {
      return opened(await api.openWorkspace());
    } catch {
      return "The folder could not be opened.";
    }
  }

  async function openRecent(index: number): Promise<string | null> {
    const api = window.workspace;
    if (!api) return null;
    await flushRef.current();
    try {
      return opened(await api.openRecent(index));
    } catch {
      return "The folder could not be opened.";
    }
  }

  openWorkspaceRef.current = openWorkspace;
  openRecentRef.current = openRecent;

  async function updatePresets() {
    const api = window.workspace;
    if (!api || updatingPresets) return;
    const folder = folderEpoch.current;
    setUpdatingPresets(true);
    try {
      const result = await api.refreshPresets();
      if (folderEpoch.current !== folder || result.status === "cancelled") return;
      setPresets(result.report);
    } catch {
      return;
    } finally {
      setUpdatingPresets(false);
    }
  }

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

  async function deletePage(page: string) {
    const api = window.workspace;
    const target = pageTarget(page);
    if (!api || target === null) return;
    const folder = folderEpoch.current;
    const removed = removedPages(target.notebookId, target.pageId);
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const next = await api.deletePage(target.notebookId, target.pageId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      commitListing(target.notebookId, next);
      setSession((current) => forgetPages(current, removed));
      setBodies((current) => dropBodies(current, removed));
    } catch {
      return;
    }
  }

  async function deleteNotebook(notebookId: string) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const next = await api.deleteNotebook(notebookId);
      if (folderEpoch.current !== folder) return;
      notebooksEpoch.current += 1;
      treeEpoch.current += 1;
      setNotebooks(next);
      if (listingRef.current?.notebookId === notebookId) assignListing(null);
      setSession((current) => forgetNotebook(current, notebookId));
      setBodies((current) => {
        const gone = new Set<string>();
        for (const id of current.keys()) {
          const location = locationOf(id);
          if (location?.kind === "page" && location.notebookId === notebookId) gone.add(id);
        }
        return dropBodies(current, gone);
      });
      setIntros((current) => {
        if (!current.has(notebookId)) return current;
        const cleared = new Map(current);
        cleared.delete(notebookId);
        return cleared;
      });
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
    assignListing({ notebookId, tree: nextTree });
    const request = ++treeEpoch.current;
    const folder = folderEpoch.current;
    void (async () => {
      await flushRef.current();
      if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
      try {
        const updated = await api.movePage(notebookId, move);
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        commitListing(notebookId, updated);
      } catch (error) {
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        if (isStaleError(error)) {
          void applyDiskRef.current([{ kind: "tree", notebookId }]);
          return;
        }
        if (!listingStillHere(notebookId)) return;
        assignListing({ notebookId, tree: before });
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

  function onIntro(notebookId: string, doc: DocNode) {
    setIntros((current) => {
      const next = new Map(current);
      next.set(notebookId, doc);
      return next;
    });
    scheduleIntro(notebookId, doc);
  }

  function onTitle(id: string, title: string) {
    const target = pageTarget(id);
    if (target !== null) {
      const current = listingRef.current;
      if (current !== null && current.notebookId === target.notebookId) {
        const tree = withTitle(current.tree, target.pageId, title);
        if (tree !== current.tree) assignListing({ notebookId: current.notebookId, tree });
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
      next[index] = { ...notebook, title };
      return next;
    });
    setSession((current) => renamePage(current, notebookAddress(notebookId), title));
    scheduleNotebookTitle(notebookId, title);
  }

  function onDeck(id: string, deck: DeckValue) {
    openingEpoch.current += 1;
    setOpening((current) => ({
      id,
      brief: current?.id === id ? current.brief : "",
      deck,
      updated: current?.id === id ? current.updated : "",
    }));
    scheduleMeta(id, { deck });
  }

  function dropPageWrite(address: string, part: "body" | "meta") {
    const pending = pendingWrites.current.get(address);
    if (pending === undefined) return;
    if (part === "body" && pending.bodyTimer !== undefined) window.clearTimeout(pending.bodyTimer);
    if (part === "meta" && pending.metaTimer !== undefined) window.clearTimeout(pending.metaTimer);
    const doc = part === "meta" ? pending.doc : undefined;
    const patch = part === "body" ? pending.patch : undefined;
    const bodyTimer = part === "meta" ? pending.bodyTimer : undefined;
    const metaTimer = part === "body" ? pending.metaTimer : undefined;
    if (doc === undefined && patch === undefined) pendingWrites.current.delete(address);
    else pendingWrites.current.set(address, { doc, patch, bodyTimer, metaTimer });
  }

  function dropNotebookWrite(id: string) {
    const pending = pendingNotebooks.current.get(id);
    if (pending === undefined) return;
    window.clearTimeout(pending.timer);
    pendingNotebooks.current.delete(id);
  }

  function dropIntroWrite(id: string) {
    const pending = pendingIntros.current.get(id);
    if (pending === undefined) return;
    window.clearTimeout(pending.timer);
    pendingIntros.current.delete(id);
  }

  function dropLibraryWrite() {
    const pending = pendingLibrary.current;
    if (pending === null) return;
    window.clearTimeout(pending.timer);
    pendingLibrary.current = null;
  }

  // A file changed outside this window. Pending text for that file is dropped, so the next write does not put it back.
  async function applyNotices(notices: readonly DiskNotice[]) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    const live = () => folderEpoch.current === folder;
    let workspaceChanged = false;
    let settingsChanged = false;
    let assetsChanged = false;
    let notebooksChanged = false;
    const notebookIds = new Set<string>();
    const introIds = new Set<string>();
    const treeIds = new Set<string>();
    const pageIds = new Map<string, { notebookId: string; pageId: string }>();
    const figureIds = new Set<string>();
    for (const notice of notices) {
      switch (notice.kind) {
        case "workspace":
          workspaceChanged = true;
          break;
        case "settings":
          settingsChanged = true;
          break;
        case "assets":
          assetsChanged = true;
          break;
        case "notebooks":
          notebooksChanged = true;
          break;
        case "notebook":
          notebooksChanged = true;
          notebookIds.add(notice.notebookId);
          break;
        case "intro":
          introIds.add(notice.notebookId);
          break;
        case "tree":
          treeIds.add(notice.notebookId);
          break;
        case "page":
          pageIds.set(pageAddress(notice.notebookId, notice.pageId), notice);
          break;
        case "figure":
          figureIds.add(pageAddress(notice.notebookId, notice.pageId));
          break;
        default:
          break;
      }
    }
    if (workspaceChanged) {
      const next = await api.readWorkspace().catch(() => null);
      if (live() && next !== null) setWorkspace(next);
    }
    if (settingsChanged && live()) {
      const next = await api.readSettings().catch(() => null);
      if (live() && next !== null && !sameJson(next, libraryRef.current)) {
        dropLibraryWrite();
        setLibrary(next);
      }
    }
    if (assetsChanged && live()) {
      const next = await api.listAssets().catch(() => null);
      if (live() && next !== null) setAssets(next);
    }
    if (notebooksChanged && live()) {
      const next = await api.listNotebooks().catch(() => null);
      if (live() && next !== null) {
        const present = new Set(next.map((notebook) => notebook.id));
        for (const notebook of notebooksRef.current) {
          if (!present.has(notebook.id)) dropNotebookWrite(notebook.id);
        }
        for (const id of notebookIds) {
          const disk = next.find((notebook) => notebook.id === id);
          const memory = notebooksRef.current.find((notebook) => notebook.id === id);
          const pending = pendingNotebooks.current.get(id);
          const changed =
            disk === undefined ||
            memory === undefined ||
            disk.title !== memory.title ||
            !sameJson(disk.numbering, memory.numbering) ||
            (pending?.title !== undefined && pending.title !== disk.title) ||
            (pending?.numbering !== undefined && !sameJson(pending.numbering, disk.numbering));
          if (changed) dropNotebookWrite(id);
        }
        setNotebooks(next);
        setSession((current) => {
          let session = forgetMissingNotebooks(current, present);
          for (const notebook of next) session = renamePage(session, notebookAddress(notebook.id), notebook.title);
          return session;
        });
      }
    }
    const reloadTree = async (notebookId: string) => {
      if (!live()) return;
      const epoch = treeEpoch.current;
      const next = await api.listTree(notebookId).catch(() => null);
      if (!live() || next === null || treeEpoch.current !== epoch) return;
      if (listingRef.current?.notebookId !== notebookId) return;
      assignListing({ notebookId, tree: next.tree });
      setSession((current) => forgetMissingPages(current, notebookId, pageIdsOf(next)));
    };
    for (const notebookId of treeIds) {
      if (live()) await reloadTree(notebookId);
    }
    for (const notebookId of introIds) {
      if (!live()) break;
      const body = await api.readIntro(notebookId).catch(() => null);
      if (!live() || body === null) continue;
      const previous = introsRef.current.get(notebookId);
      const pending = pendingIntros.current.get(notebookId);
      if (pending !== undefined && !sameJson(pending.doc, body.doc)) dropIntroWrite(notebookId);
      if (previous !== undefined && sameJson(previous, body.doc)) continue;
      setIntros((current) => {
        const next = new Map(current);
        next.set(notebookId, body.doc);
        return next;
      });
      if (previous !== undefined) setIntroRevision((current) => bumpRevision(current, notebookId));
    }
    for (const [address, target] of pageIds) {
      if (!live()) break;
      const read = await Promise.all([
        api.readBody(target.notebookId, target.pageId).catch(() => null),
        api.readMeta(target.notebookId, target.pageId).catch(() => null),
      ]);
      const body = read[0];
      const meta = read[1];
      if (!live()) break;
      if (body === null || meta === null) {
        await reloadTree(target.notebookId);
        continue;
      }
      const pending = pendingWrites.current.get(address);
      const previous = bodiesRef.current.get(address);
      if (pending?.doc !== undefined && !sameJson(pending.doc, body.doc)) dropPageWrite(address, "body");
      if (previous === undefined || !sameJson(previous, body.doc)) {
        setBodies((current) => {
          const next = new Map(current);
          next.set(address, body.doc);
          return next;
        });
        if (previous !== undefined) setBodyRevision((current) => bumpRevision(current, address));
      }
      const listing = listingRef.current;
      if (listing?.notebookId === target.notebookId) {
        const title = findTitle(listing.tree, target.pageId);
        if (title !== undefined && title !== meta.title) {
          dropPageWrite(address, "meta");
          const tree = withTitle(listing.tree, target.pageId, meta.title);
          if (tree !== listing.tree) assignListing({ notebookId: listing.notebookId, tree });
          setSession((current) => renamePage(current, address, meta.title));
        }
      }
      const opening = openingRef.current;
      if (opening?.id === address) {
        const deckChanged = !sameJson(opening.deck, meta.deck) || opening.brief !== meta.brief;
        if (deckChanged) {
          dropPageWrite(address, "meta");
          setDeckRevision((current) => bumpRevision(current, address));
        }
        if (deckChanged || opening.updated !== meta.updated) {
          setOpening({ id: address, brief: meta.brief, deck: meta.deck, updated: meta.updated });
        }
      }
    }
    for (const address of figureIds) {
      if (live()) setFigureStamp((current) => bumpRevision(current, address));
    }
  }

  applyDiskRef.current = (notices) => {
    void applyNotices(notices);
  };

  useEffect(() => {
    console.info(`[address] ${address}`);
  }, [address]);

  // A reveal records the page it belongs to. The turn that opens that page keeps it.
  useEffect(() => {
    setRevealTarget((current) => (current !== null && current.address !== address ? null : current));
  }, [address]);

  // The page in view is the one a later launch opens. Home, settings, and a notebook cover do not replace it.
  // The write waits until this folder has been restored, so the empty session is not stored over the record.
  useEffect(() => {
    if (restoredFor.current !== folderEpoch.current) return;
    const parsed = locationOf(address);
    if (parsed === null || parsed.kind !== "page") return;
    if (rememberedPage.current === address) return;
    rememberedPage.current = address;
    void window.workspace?.rememberPage(parsed.notebookId, parsed.pageId);
  }, [address]);

  // The row is what a later launch opens. The write waits until this folder has been restored.
  useEffect(() => {
    if (tabsArmed.current !== folderEpoch.current) return;
    const row = rowOf(session);
    const key = JSON.stringify(row);
    if (rememberedTabs.current === key) return;
    rememberedTabs.current = key;
    void window.workspace?.rememberTabs(row.tabs, row.active);
  }, [session]);

  // A refresh keeps the tabs of this window, including the pages each tab has shown.
  useEffect(() => {
    try {
      writeWindowSession(window.sessionStorage, session);
    } catch {
      return;
    }
  }, [session]);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    return api.onNewWorkspaceRequest(() => {
      setCreating(true);
    });
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    return api.onOpenWorkspaceRequest(() => {
      void openWorkspaceRef.current();
    });
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    return api.onOpenRecentRequest((index) => {
      void openRecentRef.current(index);
    });
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    return api.onDisk((notices) => {
      applyDiskRef.current(notices);
    });
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    if (workspace === undefined || (workspace !== null && !creating)) return;
    let cancelled = false;
    void api.listRecent().then(
      (next) => {
        if (!cancelled) setRecent(next);
      },
      () => {
        if (!cancelled) setRecent([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [workspace, creating]);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const load = () => {
      const folder = folderEpoch.current;
      void api.readPresets().then(
        (report) => {
          if (folderEpoch.current === folder) setPresets(report);
        },
        () => {
          if (folderEpoch.current === folder) setPresets(null);
        },
      );
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      window.removeEventListener("focus", load);
    };
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    void api.readWorkspace().then(
      (next) => {
        if (folderEpoch.current === folder) setWorkspace(next);
      },
      () => {
        if (folderEpoch.current === folder) setWorkspace(null);
      },
    );
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    void api.readSettings().then(
      (next) => {
        if (folderEpoch.current !== folder) return;
        setLibrary(next);
      },
      () => undefined,
    );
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
        setSession((current) => forgetMissingNotebooks(current, new Set(next.map((notebook) => notebook.id))));
        void restoreReading(folder, next);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    let cancelled = false;
    void api.listAssets().then(
      (next) => {
        if (cancelled || folderEpoch.current !== folder) return;
        setAssets(next);
      },
      () => undefined,
    );
    void api.listOpenApps().then(
      (menu) => {
        if (!cancelled && folderEpoch.current === folder) setOpenApps(menu);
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
          assignListing({ notebookId, tree: next.tree });
          setSession((current) => forgetMissingPages(current, notebookId, pageIdsOf(next)));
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

  useEffect(() => {
    const notebookId = activeNotebookId;
    const api = window.workspace;
    if (notebookId === null || drawn === null || !api) return;
    const epoch = folderEpoch.current;
    if (requestedEpoch.current !== epoch) {
      requestedBodies.current = new Map();
      requestedEpoch.current = epoch;
    }
    for (const address of sidebarAddresses(notebookId, drawn.tree)) {
      if (bodies.has(address) || requestedBodies.current.has(address)) continue;
      const target = pageTarget(address);
      if (target === null) continue;
      const ticket = ++requestedTicket.current;
      requestedBodies.current.set(address, ticket);
      const finish = () => {
        if (requestedBodies.current.get(address) === ticket) requestedBodies.current.delete(address);
      };
      void api.readBody(target.notebookId, target.pageId).then(
        (body) => {
          finish();
          if (folderEpoch.current !== epoch) return;
          setBodies((current) => {
            if (current.has(address)) return current;
            const next = new Map(current);
            next.set(address, body.doc);
            return next;
          });
        },
        () => {
          finish();
          if (folderEpoch.current !== epoch) return;
          setBodies((current) => {
            if (current.has(address)) return current;
            const next = new Map(current);
            next.set(address, emptyDocument());
            return next;
          });
        },
      );
    }
  }, [activeNotebookId, drawn, bodies]);

  useEffect(() => {
    const id = coverNotebookId;
    const api = window.workspace;
    if (id === null || !api) return;
    if (intros.has(id)) return;
    // A reply that started before the folder changed is dropped.
    const epoch = folderEpoch.current;
    void api.readIntro(id).then(
      (body) => {
        if (folderEpoch.current !== epoch) return;
        setIntros((current) => {
          if (current.has(id)) return current;
          const next = new Map(current);
          next.set(id, body.doc);
          return next;
        });
      },
      () => undefined,
    );
  }, [coverNotebookId, intros]);

  const doc = activePageAddress === null ? undefined : bodies.get(activePageAddress);
  const title =
    location.kind !== "page"
      ? ""
      : (findTitle(drawn?.tree ?? [], location.pageId) ?? entry?.title ?? "");
  const pageOpening = opening?.id === activePageAddress ? opening : null;
  const notebookSummary =
    activeNotebookId === null ? undefined : notebooks.find((notebook) => notebook.id === activeNotebookId);
  const bookStyle = notebookSummary?.style ?? "mathematics";
  const numbering = notebookSummary?.numbering ?? defaultNumbering();
  // Statements, environments, and macros are the workspace's, so every notebook uses them.
  // A notebook may still store its own. This stage does not apply them.
  // How a notebook would replace the workspace value is not decided.
  const statementSettings = library.statements;
  const notation = library.notation;
  bindCustomLabels(notation.environments);
  bindStatementWords(notation.words);
  bindFormLabels(notation.forms);
  bindListLabels(notation.lists);
  setFormulaMacros(macroPreface(notation.macros));
  const kinds = useMemo(() => statementKindSet(notation.environments), [notation]);
  const numbers = pageNumbers(drawn?.tree ?? [], numbering, bookStyle);
  const statementNumbers = useMemo(() => {
    if (activeNotebookId === null || drawn === null) return noStatementNumbers;
    const addresses = sidebarAddresses(activeNotebookId, drawn.tree);
    if (addresses.some((address) => !bodies.has(address))) return noStatementNumbers;
    return spellStatements(
      bookOccurrences(activeNotebookId, drawn.tree, bodies, [], kinds),
      numberNodes(drawn.tree),
      statementSettings,
      bookStyle,
      numbering,
      notation.environments,
    );
  }, [activeNotebookId, drawn, bodies, statementSettings, bookStyle, numbering, kinds, notation]);
  const statementTargets = useMemo(() => {
    if (activeNotebookId === null || drawn === null) return noStatementTargets;
    const addresses = sidebarAddresses(activeNotebookId, drawn.tree);
    if (addresses.some((address) => !bodies.has(address))) return noStatementTargets;
    return notebookTargets(activeNotebookId, drawn.tree, bodies, statementNumbers, kinds);
  }, [activeNotebookId, drawn, bodies, statementNumbers, kinds]);
  const pageTargets = useMemo(() => {
    if (activeNotebookId === null || drawn === null) return noPageTargets;
    return notebookPageTargets(drawn.tree, numbering, bookStyle);
  }, [activeNotebookId, drawn, numbering, bookStyle]);
  const introDoc = activeNotebookId === null ? undefined : intros.get(activeNotebookId);
  const introStatementNumbers = useMemo(() => {
    if (introDoc === undefined) return noStatementNumbers;
    const occurrences = statementOccurrences(upgradeStatements(introDoc), kinds).map((mark) => ({
      id: mark.id,
      kind: mark.kind,
      pageId: "",
      chain: [] as const,
    }));
    return spellStatements(occurrences, [], statementSettings, bookStyle, numbering, notation.environments);
  }, [introDoc, statementSettings, bookStyle, numbering, kinds, notation]);

  function toggleNumbered(pageId: string) {
    if (activeNotebookId === null || notebookSummary === undefined) return;
    const pending = pendingNotebooks.current.get(activeNotebookId)?.numbering;
    const current = pending ?? notebookSummary.numbering;
    const unnumbered = current.unnumbered.includes(pageId)
      ? current.unnumbered.filter((id) => id !== pageId)
      : [...current.unnumbered, pageId];
    applyNumbering(activeNotebookId, { ...current, unnumbered });
  }

  // Only the statement's own page receives the id.
  const reveal = revealTarget !== null && revealTarget.address === address ? revealTarget.id : null;

  function openStatement(id: string, where: OpenWhere) {
    if (activeNotebookId === null) return;
    const destination = statementDestination(
      statementTargets,
      id,
      where,
      activeNotebookId,
      entry?.id ?? null,
    );
    if (destination === null) return;
    setRevealTarget({ id: destination.reveal, address: destination.address });
    if (destination.show) show({ id: destination.address, title: destination.title }, where);
  }

  function openPage(id: string, where: OpenWhere) {
    if (activeNotebookId === null) return;
    const target = pageTargets.get(id);
    if (target === undefined) return;
    show({ id: pageAddress(activeNotebookId, id), title: target.title }, where);
  }

  function onRevealed() {
    setRevealTarget(null);
  }

  function previewOf(aim: ReferenceAim): ReferencePreview | null {
    if (activeNotebookId === null) return null;
    const pageId = aim.kind === "page" ? aim.id : statementTargets.get(aim.id)?.pageId;
    if (pageId === undefined) return null;
    const body = bodies.get(pageAddress(activeNotebookId, pageId));
    if (body === undefined) return null;
    const doc = aim.kind === "page" ? upgradeFigures(upgradeStatements(body)) : statementDoc(body, aim.id);
    return doc === null ? null : { doc, statementNumbers };
  }

  let column: ReactNode;
  if (workspace === undefined) {
    column = null;
  } else if (workspace === null || creating) {
    column = (
      <CreateWorkspaceView
        canCancel={workspace !== null}
        onCreate={createWorkspace}
        onOpen={openWorkspace}
        recent={recent}
        onOpenRecent={openRecent}
        notice={folderNotice}
        onCancel={() => {
          setCreating(false);
        }}
      />
    );
  } else if (location.kind === "home") {
    column = (
      <HomeView
        notebooks={notebooks}
        assets={assets}
        apps={openMenu(openApps, "asset")}
        onOpen={(id, where) => {
          openNotebook(id, where);
        }}
        onOpenAsset={(assetId, appId) => {
          const api = window.workspace;
          if (!api) return;
          openInChosenApp("asset", appId, () => api.openAsset(assetId, appId));
        }}
        onCopyAsset={(assetId) => {
          void window.workspace?.copyAssetPath(assetId);
        }}
        onCreate={() => {
          void createNotebook();
        }}
        onOpenSettings={(id) => {
          openNotebookSettings(id);
        }}
        onDelete={(id, notebookTitle) => {
          setPendingNotebook({ id, title: notebookTitle });
        }}
      />
    );
  } else if (location.kind === "settings") {
    column = (
      <SettingsView
        statements={statementSettings}
        notation={notation}
        onStatements={(next) => {
          applyLibrary({ statements: next });
        }}
        onNotation={(next) => {
          applyLibrary({ notation: next });
        }}
      />
    );
  } else if (location.kind === "notebook") {
    const notebookId = location.notebookId;
    column = (
      <NotebookView
        notebookId={notebookId}
        title={notebookSummary?.title ?? ""}
        updated={notebookSummary?.updated ?? ""}
        intro={intros.get(notebookId) ?? null}
        statementNumbers={introStatementNumbers}
        statementTargets={statementTargets}
        pageTargets={pageTargets}
        notation={notation}
        pageId=""
        onOpenStatement={openStatement}
        onOpenPage={openPage}
        previewOf={previewOf}
        reveal={reveal}
        onRevealed={onRevealed}
        introRevision={introRevision.get(notebookId) ?? 0}
        onTitle={onNotebookTitle}
        onIntro={onIntro}
        onOpenSettings={openNotebookSettings}
      />
    );
  } else if (location.kind === "notebookSettings") {
    const notebookId = location.notebookId;
    column = (
      <NotebookSettingsView
        settings={numbering}
        tree={drawn?.tree ?? []}
        onSettings={(next) => {
          applyNumbering(notebookId, next);
        }}
        onDelete={() => {
          const stored = notebookSummary?.title ?? "";
          setPendingNotebook({ id: notebookId, title: stored.length === 0 ? UNTITLED_TITLE : stored });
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
        bodyRevision={bodyRevision.get(address) ?? 0}
        deckRevision={deckRevision.get(address) ?? 0}
        figureStamp={figureStamp.get(address) ?? 0}
        statementNumbers={statementNumbers}
        statementTargets={statementTargets}
        pageTargets={pageTargets}
        notation={notation}
        notebookId={location.notebookId}
        pageId={location.pageId}
        onOpenStatement={openStatement}
        onOpenPage={openPage}
        previewOf={previewOf}
        reveal={reveal}
        onRevealed={onRevealed}
        onDoc={onDoc}
        onTitle={onTitle}
        onDeck={onDeck}
      />
    );
  }

  return (
    <div className={styles.shell} data-shell="" data-frame="">
      <Sidebar
        notebookId={activeNotebookId}
        title={notebookSummary?.title ?? ""}
        tree={drawn?.tree ?? []}
        numbers={numbers}
        unnumberedIds={numbering.unnumbered}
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
        onDelete={(pageId, pageTitle) => {
          if (activeNotebookId === null) return;
          setPendingDelete({ address: pageAddress(activeNotebookId, pageId), title: pageTitle });
        }}
        onOpenNotebookSettings={() => {
          if (activeNotebookId === null) return;
          openNotebookSettings(activeNotebookId);
        }}
        onToggleNumbered={toggleNumbered}
        onItemsChange={onItemsChange}
        collapsedIds={activeNotebookId === null ? [] : (collapsedByNotebook[activeNotebookId] ?? [])}
        onCollapsedChange={onCollapsedChange}
        workspaceTitle={workspace?.title ?? ""}
        apps={workspace !== null && workspace !== undefined && !creating ? openMenu(openApps, "workspace") : null}
        onOpenWorkspace={(appId) => {
          const api = window.workspace;
          if (!api) return;
          openInChosenApp("workspace", appId, () => api.openWorkspaceIn(appId));
        }}
        onCopyWorkspace={() => {
          void window.workspace?.copyWorkspacePath();
        }}
      />
      <div className={styles.lectern}>
        {workspace !== null && workspace !== undefined && !creating && folderNotice !== null ? (
          <Callout kind="error">
            <p>{folderNotice}</p>
          </Callout>
        ) : null}
        {workspace !== null && workspace !== undefined && !creating && presets !== null ? (
          <PresetsBar
            report={presets}
            busy={updatingPresets}
            onUpdate={() => {
              void updatePresets();
            }}
          />
        ) : null}
        <main className={styles.main}>
          <div className={styles.row} data-chrome="">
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
              onReorder={reorderTab}
            />
            <div className={styles.end}>
              {location.kind === "page" && activeNotebookId !== null ? (
                <Dropdown
                  align="end"
                  items={[
                    {
                      key: "add",
                      label: "Add page",
                      onSelect: () => {
                        void createPage(activeNotebookId, location.pageId);
                      },
                    },
                    {
                      key: "copy",
                      label: "Copy page id",
                      onSelect: () => {
                        void copyText(address);
                      },
                    },
                    {
                      key: "number",
                      label: numbering.unnumbered.includes(location.pageId) ? "Number this page" : "Leave unnumbered",
                      onSelect: () => {
                        toggleNumbered(location.pageId);
                      },
                    },
                    {
                      key: "delete",
                      label: <span className={warning.label}>Delete</span>,
                      onSelect: () => {
                        setPendingDelete({
                          address,
                          title: title.length === 0 ? UNTITLED_TITLE : title,
                        });
                      },
                    },
                  ]}
                  trigger={
                    <Button
                      type="button"
                      variant="ghost"
                      size="medium"
                      aria-label="Page actions"
                      startIcon={Ellipsis as NonNullable<ButtonProps["startIcon"]>}
                    />
                  }
                />
              ) : null}
            </div>
          </div>
          {column}
        </main>
      </div>
      {pendingDelete === null ? null : (
        <DeletePageDialog
          title={pendingDelete.title}
          onClose={() => setPendingDelete(null)}
          onConfirm={() => {
            const address = pendingDelete.address;
            setPendingDelete(null);
            void deletePage(address);
          }}
        />
      )}
      {pendingNotebook === null ? null : (
        <DeleteNotebookDialog
          title={pendingNotebook.title}
          onClose={() => setPendingNotebook(null)}
          onConfirm={() => {
            const id = pendingNotebook.id;
            setPendingNotebook(null);
            void deleteNotebook(id);
          }}
        />
      )}
    </div>
  );
}
