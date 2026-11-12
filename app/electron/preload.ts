/**
 * The sandboxed preload. It exposes window.workspace and does not read the disk.
 */

import { contextBridge, ipcRenderer } from "electron";
import { workspaceChannels, type WorkspaceApi } from "../contract.ts";

const api: WorkspaceApi = {
  openFolder: () => ipcRenderer.invoke(workspaceChannels.openFolder),
  listTree: () => ipcRenderer.invoke(workspaceChannels.listTree),
  readBody: (id) => ipcRenderer.invoke(workspaceChannels.readBody, id),
  writeBody: (id, markdown) =>
    ipcRenderer.invoke(workspaceChannels.writeBody, id, markdown),
  createPage: (parentId) => ipcRenderer.invoke(workspaceChannels.createPage, parentId),
  movePage: (move) => ipcRenderer.invoke(workspaceChannels.movePage, move),
};

contextBridge.exposeInMainWorld("workspace", api);
