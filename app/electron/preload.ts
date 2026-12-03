/**
 * The sandboxed preload. It exposes window.workspace and does not read the disk.
 */

import { contextBridge, ipcRenderer } from "electron";
import { workspaceChannels, workspaceEvents, type DiskNotice, type WorkspaceApi } from "../contract.ts";

const api: WorkspaceApi = {
  readWorkspace: () => ipcRenderer.invoke(workspaceChannels.readWorkspace),
  createWorkspace: (title) => ipcRenderer.invoke(workspaceChannels.createWorkspace, title),
  openWorkspace: () => ipcRenderer.invoke(workspaceChannels.openWorkspace),
  listRecent: () => ipcRenderer.invoke(workspaceChannels.listRecent),
  openRecent: (index) => ipcRenderer.invoke(workspaceChannels.openRecent, index),
  onNewWorkspaceRequest: (listener) => {
    const onRequest = () => listener();
    ipcRenderer.on(workspaceEvents.newWorkspace, onRequest);
    return () => {
      ipcRenderer.removeListener(workspaceEvents.newWorkspace, onRequest);
    };
  },
  onOpenWorkspaceRequest: (listener) => {
    const onRequest = () => listener();
    ipcRenderer.on(workspaceEvents.openWorkspace, onRequest);
    return () => {
      ipcRenderer.removeListener(workspaceEvents.openWorkspace, onRequest);
    };
  },
  onOpenRecentRequest: (listener) => {
    const onRequest = (_event: unknown, index: unknown) => {
      if (typeof index === "number" && Number.isInteger(index) && index >= 0) listener(index);
    };
    ipcRenderer.on(workspaceEvents.openRecent, onRequest);
    return () => {
      ipcRenderer.removeListener(workspaceEvents.openRecent, onRequest);
    };
  },
  inset: process.platform === "darwin",
  readPresets: () => ipcRenderer.invoke(workspaceChannels.readPresets),
  refreshPresets: () => ipcRenderer.invoke(workspaceChannels.refreshPresets),
  listNotebooks: () => ipcRenderer.invoke(workspaceChannels.listNotebooks),
  listAssets: () => ipcRenderer.invoke(workspaceChannels.listAssets),
  listOpenApps: () => ipcRenderer.invoke(workspaceChannels.listOpenApps),
  openAsset: (id, appId) => ipcRenderer.invoke(workspaceChannels.openAsset, id, appId),
  copyAssetPath: (id) => ipcRenderer.invoke(workspaceChannels.copyAssetPath, id),
  openWorkspaceIn: (appId) => ipcRenderer.invoke(workspaceChannels.openWorkspaceIn, appId),
  copyWorkspacePath: () => ipcRenderer.invoke(workspaceChannels.copyWorkspacePath),
  readSettings: () => ipcRenderer.invoke(workspaceChannels.readSettings),
  updateSettings: (patch) => ipcRenderer.invoke(workspaceChannels.updateSettings, patch),
  createNotebook: (title) => ipcRenderer.invoke(workspaceChannels.createNotebook, title),
  updateNotebook: (notebookId, patch) =>
    ipcRenderer.invoke(workspaceChannels.updateNotebook, notebookId, patch),
  readIntro: (notebookId) => ipcRenderer.invoke(workspaceChannels.readIntro, notebookId),
  writeIntro: (notebookId, body) =>
    ipcRenderer.invoke(workspaceChannels.writeIntro, notebookId, body),
  listTree: (notebookId) => ipcRenderer.invoke(workspaceChannels.listTree, notebookId),
  readBody: (notebookId, id) => ipcRenderer.invoke(workspaceChannels.readBody, notebookId, id),
  readFigure: (notebookId, pageId, src) =>
    ipcRenderer.invoke(workspaceChannels.readFigure, notebookId, pageId, src),
  readFigureProgram: (notebookId, pageId, src) =>
    ipcRenderer.invoke(workspaceChannels.readFigureProgram, notebookId, pageId, src),
  writeBody: (notebookId, id, body) =>
    ipcRenderer.invoke(workspaceChannels.writeBody, notebookId, id, body),
  readMeta: (notebookId, id) => ipcRenderer.invoke(workspaceChannels.readMeta, notebookId, id),
  updateMeta: (notebookId, id, patch) =>
    ipcRenderer.invoke(workspaceChannels.updateMeta, notebookId, id, patch),
  createPage: (notebookId, parentId) =>
    ipcRenderer.invoke(workspaceChannels.createPage, notebookId, parentId),
  movePage: (notebookId, move) => ipcRenderer.invoke(workspaceChannels.movePage, notebookId, move),
  deletePage: (notebookId, id) => ipcRenderer.invoke(workspaceChannels.deletePage, notebookId, id),
  deleteNotebook: (notebookId) => ipcRenderer.invoke(workspaceChannels.deleteNotebook, notebookId),
  openExternal: (url) => ipcRenderer.invoke(workspaceChannels.openExternal, url),
  readReading: () => ipcRenderer.invoke(workspaceChannels.readReading),
  rememberPage: (notebookId, pageId) => ipcRenderer.invoke(workspaceChannels.rememberPage, notebookId, pageId),
  rememberCollapsed: (notebookId, collapsed) =>
    ipcRenderer.invoke(workspaceChannels.rememberCollapsed, notebookId, collapsed),
  rememberTabs: (tabs, active) => ipcRenderer.invoke(workspaceChannels.rememberTabs, tabs, active),
  onDisk: (listener) => {
    const onNotice = (_event: unknown, notices: unknown) => {
      if (Array.isArray(notices)) listener(notices as DiskNotice[]);
    };
    ipcRenderer.on(workspaceEvents.disk, onNotice);
    return () => {
      ipcRenderer.removeListener(workspaceEvents.disk, onNotice);
    };
  },
};

contextBridge.exposeInMainWorld("workspace", api);
