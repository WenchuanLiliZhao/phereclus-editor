/**
 * The sandboxed preload. It exposes window.workspace and does not read the disk.
 */

import { contextBridge, ipcRenderer } from "electron";
import { workspaceChannels, workspaceEvents, type WorkspaceApi } from "../contract.ts";

const api: WorkspaceApi = {
  readWorkspace: () => ipcRenderer.invoke(workspaceChannels.readWorkspace),
  createWorkspace: (title) => ipcRenderer.invoke(workspaceChannels.createWorkspace, title),
  openWorkspace: () => ipcRenderer.invoke(workspaceChannels.openWorkspace),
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
  readPresets: () => ipcRenderer.invoke(workspaceChannels.readPresets),
  refreshPresets: () => ipcRenderer.invoke(workspaceChannels.refreshPresets),
  listNotebooks: () => ipcRenderer.invoke(workspaceChannels.listNotebooks),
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
};

contextBridge.exposeInMainWorld("workspace", api);
