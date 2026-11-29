import type { DocNode } from "../document/node.ts";
import type { CaretAt, LabCaret } from "./caret.ts";

export type DemoApi = {
  caret(): LabCaret;
  placeCaret(text: string, at: CaretAt): void;
  pointAfter(text: string, dx: number): { x: number; y: number };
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
