/**
 * The sandboxed preload. It exposes window.workspace and does not read the disk.
 */

import { contextBridge, ipcRenderer } from "electron";
import { workspaceChannels, type WorkspaceApi } from "../contract.ts";

const api: WorkspaceApi = {
  openFolder: () => ipcRenderer.invoke(workspaceChannels.openFolder),
  listTree: () => ipcRenderer.invoke(workspaceChannels.listTree),
  readBody: (id) => ipcRenderer.invoke(workspaceChannels.readBody, id),
  writeBody: (id, body) => ipcRenderer.invoke(workspaceChannels.writeBody, id, body),
  readMeta: (id) => ipcRenderer.invoke(workspaceChannels.readMeta, id),
  updateMeta: (id, patch) => ipcRenderer.invoke(workspaceChannels.updateMeta, id, patch),
  createPage: (parentId) => ipcRenderer.invoke(workspaceChannels.createPage, parentId),
  movePage: (move) => ipcRenderer.invoke(workspaceChannels.movePage, move),
  moveToTrash: (id) => ipcRenderer.invoke(workspaceChannels.moveToTrash, id),
  putBack: (id) => ipcRenderer.invoke(workspaceChannels.putBack, id),
  deletePermanently: (id) => ipcRenderer.invoke(workspaceChannels.deletePermanently, id),
  emptyTrash: () => ipcRenderer.invoke(workspaceChannels.emptyTrash),
};

contextBridge.exposeInMainWorld("workspace", api);
