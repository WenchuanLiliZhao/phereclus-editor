import type { DocNode } from "../document/node.ts";

export type DemoApi = {
  getDoc(): DocNode;
  setDoc(doc: DocNode): void;
};

declare global {
  interface Window {
    __demo?: DemoApi;
  }
}
