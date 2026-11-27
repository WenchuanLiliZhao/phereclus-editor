import type { DocNode } from "../document/node.ts";

export type DemoApi = {
  getDoc(): DocNode;
  setDoc(doc: DocNode): void;
  statementOpens(): { id: string; where: "current" | "new-tab" }[];
  pageOpens(): { id: string; where: "current" | "new-tab" }[];
  reveal(id: string): void;
  statementRevealed(): boolean;
  selection(): string;
};

declare global {
  interface Window {
    __demo?: DemoApi;
  }
}
