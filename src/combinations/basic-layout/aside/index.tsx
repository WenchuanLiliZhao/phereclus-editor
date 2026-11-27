/* Aside.

   The column at the end of the reading. The frame does not know what it holds: a page may set controls there,
   the details of what it shows, or anything else that stands beside the reading and is not the reading.
   A page writes an Aside among its own matter, and what the Aside holds is drawn in the column of the frame,
   so whatever the page and the column share stays in the page. The column is drawn only while an Aside is written.
   On a narrow frame the column leaves the row, and a control at the end of the bar opens it over the reading. */

import { useContext, useLayoutEffect, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { AsideSlotContext } from "./slot";
import styles from "./s.module.scss";

/* What an Aside is given.

   The label names the column to a reader, and names the control that opens it on a narrow frame. */

type AsideProps = {
  label: string;
  children: ReactNode;
};

/* The Aside.

   It stands in the nearest frame. Outside a frame, and while the column is closed, it draws nothing. */

export function Aside({ label, children }: AsideProps) {
  const slot = useContext(AsideSlotContext);
  const claim = slot?.claim;
  useLayoutEffect(() => claim?.(label), [claim, label]);
  if (!slot?.node) return null;
  return createPortal(children, slot.node);
}

/* Where the column stands.

   The pane is the column beside the reading. The panel is what a narrow frame opens over the reading. */

type AsidePlace = "pane" | "panel";

/* What the column is given.

   The ref receives the node an Aside draws into. */

type AsideColumnProps = {
  id: string;
  label: string;
  placed: AsidePlace;
  unscrollable?: boolean;
  ref: Ref<HTMLDivElement>;
};

/* The column. */

export function AsideColumn({ id, label, placed, unscrollable = false, ref }: AsideColumnProps) {
  return (
    <aside
      id={id}
      className={styles.root}
      aria-label={label}
      data-placed={placed}
      data-unscrollable={unscrollable ? "" : undefined}
    >
      <div ref={ref} className={styles.scroll} />
    </aside>
  );
}
