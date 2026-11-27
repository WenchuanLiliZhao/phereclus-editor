/* Aside slot.

   What the frame shares with an Aside written inside it: the node its column draws into,
   and the claim by which the frame learns the Aside's name. A page writes one Aside; the claim returns its release. */

import { createContext } from "react";

/* The slot. */

export type AsideSlot = {
  node: HTMLElement | null;
  claim: (label: string) => () => void;
};

export const AsideSlotContext = createContext<AsideSlot | null>(null);
