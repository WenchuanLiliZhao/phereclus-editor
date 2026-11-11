import type { ReactNode } from "react";

export type BlockState = "idle" | "selected" | "editing" | "error";

export interface BlockProps {
  state: BlockState;
  children?: ReactNode;
}

export type { BlockSpec } from "./registry.ts";
