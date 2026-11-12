/**
 * The product window. It holds the page tree, the tabs open in this window, and the bodies already read.
 */

import { useEffect, useRef, useState } from "react";
import type { DirectoryItem } from "phereclus";
import type { PageNode } from "../contract.ts";
import { movedPage } from "../workspace/tree.ts";
import { pageTitle } from "../workspace/title.ts";
import { Page } from "./page.tsx";
import { Sidebar } from "./sidebar.tsx";
import styles from "./shell.module.scss";
import { Tabs, type OpenTab } from "./tabs.tsx";

const writeDelay = 400;

type Session = {
  tabs: readonly OpenTab[];
  activeId: string | null;
};

type PendingWrite = {
  markdown: string;
  timer: number;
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

function titlesFromBodies(nodes: readonly PageNode[], bodies: ReadonlyMap<string, string>): readonly PageNode[] {
  if (nodes.length === 0) return nodes;
  let changed = false;
  const next = nodes.map((node) => {
    const children = titlesFromBodies(node.children, bodies);
    const markdown = bodies.get(node.id);
    const title = markdown === undefined ? node.title : pageTitle(markdown);
    if (title === node.title && children === node.children) return node;
    changed = true;
    return { id: node.id, title, children };
  });
  return changed ? next : nodes;
}

function withTabTitle(tabs: readonly OpenTab[], id: string, title: string): readonly OpenTab[] {
  let changed = false;
  const next = tabs.map((tab) => {
    if (tab.id !== id || tab.title === title) return tab;
    changed = true;
    return { id: tab.id, title };
  });
  return changed ? next : tabs;
}

export function Shell() {
  const [tree, setTree] = useState<readonly PageNode[]>([]);
  const [session, setSession] = useState<Session>({ tabs: [], activeId: null });
  const [bodies, setBodies] = useState<Map<string, string>>(() => new Map());

  const treeRef = useRef(tree);
  treeRef.current = tree;
  const bodiesRef = useRef(bodies);
  bodiesRef.current = bodies;
  const treeEpoch = useRef(0);
  const folderEpoch = useRef(0);
  const pendingWrites = useRef(new Map<string, PendingWrite>());
  const flushRef = useRef<() => Promise<void>>(async () => undefined);

  const activeId = session.activeId;

  function discardPending() {
    for (const pending of pendingWrites.current.values()) {
      window.clearTimeout(pending.timer);
    }
    pendingWrites.current.clear();
  }

  function flushPending(): Promise<void> {
    const api = window.workspace;
    const jobs = [...pendingWrites.current.entries()];
    pendingWrites.current.clear();
    for (const [, job] of jobs) window.clearTimeout(job.timer);
    if (!api || jobs.length === 0) return Promise.resolve();
    return Promise.all(jobs.map(([id, job]) => api.writeBody(id, job.markdown))).then(
      () => undefined,
      () => undefined,
    );
  }

  flushRef.current = flushPending;

  function scheduleWrite(id: string, markdown: string) {
    const existing = pendingWrites.current.get(id);
    if (existing) window.clearTimeout(existing.timer);
    const timer = window.setTimeout(() => {
      pendingWrites.current.delete(id);
      if (!window.workspace) return;
      void window.workspace.writeBody(id, markdown);
    }, writeDelay);
    pendingWrites.current.set(id, { markdown, timer });
  }

  useEffect(() => {
    const api = window.workspace;
    if (!api) return;
    const epoch = treeEpoch.current;
    let cancelled = false;
    void api.listTree().then(
      (next) => {
        if (cancelled || treeEpoch.current !== epoch) return;
        setTree(next);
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
  }, [activeId]);

  useEffect(() => {
    const id = activeId;
    const api = window.workspace;
    if (id === null || !api) return;
    if (bodiesRef.current.has(id)) return;
    const epoch = folderEpoch.current;
    void api.readBody(id).then(
      (markdown) => {
        if (folderEpoch.current !== epoch) return;
        setBodies((current) => {
          if (current.has(id)) return current;
          const next = new Map(current);
          next.set(id, markdown);
          return next;
        });
      },
      () => undefined,
    );
  }, [activeId]);

  function openPage(id: string, title: string) {
    setSession((current) => {
      const tabs = current.tabs.some((tab) => tab.id === id)
        ? current.tabs
        : [...current.tabs, { id, title }];
      if (tabs === current.tabs && current.activeId === id) return current;
      return { tabs, activeId: id };
    });
  }

  function closeTab(id: string) {
    setSession((current) => {
      const index = current.tabs.findIndex((tab) => tab.id === id);
      if (index < 0) return current;
      const tabs = current.tabs.filter((tab) => tab.id !== id);
      if (current.activeId !== id) return { tabs, activeId: current.activeId };
      const neighbour = tabs[index - 1] ?? tabs[index];
      return { tabs, activeId: neighbour?.id ?? null };
    });
  }

  function activateTab(id: string) {
    setSession((current) => {
      if (current.activeId === id) return current;
      if (!current.tabs.some((tab) => tab.id === id)) return current;
      return { tabs: current.tabs, activeId: id };
    });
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
      setTree(next);
      setSession({ tabs: [], activeId: null });
      setBodies(new Map());
    } catch {
      return;
    }
  }

  async function createPage(parentId: string | null) {
    const api = window.workspace;
    if (!api) return;
    const folder = folderEpoch.current;
    await flushRef.current();
    if (folderEpoch.current !== folder) return;
    try {
      const created = await api.createPage(parentId);
      if (folderEpoch.current !== folder) return;
      treeEpoch.current += 1;
      setTree(titlesFromBodies(created.tree, bodiesRef.current));
      openPage(created.id, created.title);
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
        setTree(titlesFromBodies(updated, bodiesRef.current));
      } catch {
        if (treeEpoch.current !== request || folderEpoch.current !== folder) return;
        setTree(titlesFromBodies(before, bodiesRef.current));
      }
    })();
  }

  function onMarkdown(id: string, markdown: string) {
    const title = pageTitle(markdown);
    setBodies((current) => {
      if (current.get(id) === markdown) return current;
      const next = new Map(current);
      next.set(id, markdown);
      return next;
    });
    setTree((current) => withTitle(current, id, title));
    setSession((current) => {
      const tabs = withTabTitle(current.tabs, id, title);
      if (tabs === current.tabs) return current;
      return { tabs, activeId: current.activeId };
    });
    scheduleWrite(id, markdown);
  }

  const markdown = activeId === null ? undefined : bodies.get(activeId);

  return (
    <div className={styles.shell} data-shell="">
      <Sidebar
        tree={tree}
        onOpenFolder={openFolder}
        onCreatePage={createPage}
        onOpenPage={openPage}
        onItemsChange={onItemsChange}
      />
      <main className={styles.main}>
        <Tabs tabs={session.tabs} activeId={activeId} onActivate={activateTab} onClose={closeTab} />
        <Page activeId={activeId} markdown={markdown} onMarkdown={onMarkdown} />
      </main>
    </div>
  );
}
