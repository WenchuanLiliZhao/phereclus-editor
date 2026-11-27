/* Menu.

   The panel a narrow frame opens from the bar.
   It holds the sections, and the contents of the open section where there are any.
   It covers the reading and does not cover the bar.
   When the frame does not scroll, the panel does not either. */

import type { MouseEvent } from "react";
import { useId, useLayoutEffect, useState } from "react";
import { NavSection, type NavItem } from "../nav";
import { ListLabel, Contents, type ContentsGroup } from "../contents";
import { writeLabelGap } from "../contents/ink";
import styles from "./s.module.scss";

/* What the panel is given.

   The id is the one the menu control names. A link inside the panel closes it. */

type MenuProps = {
  id: string;
  items: NavItem[];
  groups: ContentsGroup[];
  unscrollable?: boolean;
  onClose: () => void;
};

/* The gap.

   The sections keep a gap between their boxes. The label is set so the distance from its ink
   to the first section is the distance from one section's ink to the next.
   The reading is taken again when the panel changes size or a face loads. */

function useSectionGap(node: HTMLElement | null, key: string) {
  useLayoutEffect(() => {
    if (!node) return;

    let alive = true;

    const apply = () => {
      if (!alive) return;
      const label = node.querySelector<HTMLElement>(":scope > p");
      const list = node.querySelector<HTMLElement>(":scope > div");
      const line = list?.querySelector<HTMLElement>("a");
      if (!label || !list || !line) return;
      writeLabelGap(label, list, line);
    };

    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    void document.fonts?.ready.then(apply);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [node, key]);
}

/* The panel.

   The sections come first, each still a medium control, and the contents follow in their own groups. */

export function Menu({ id, items, groups, unscrollable = false, onClose }: MenuProps) {
  const sectionsId = useId();
  const [sections, setSections] = useState<HTMLElement | null>(null);
  const key = items.map((item) => item.title).join("\n");
  useSectionGap(sections, key);

  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target instanceof Element && event.target.closest("a")) onClose();
  }

  return (
    <div className={styles.menu} id={id} data-unscrollable={unscrollable ? "" : undefined} onClick={onClick}>
      <nav ref={setSections} className={styles.sections} aria-labelledby={sectionsId}>
        <ListLabel id={sectionsId}>Sections</ListLabel>
        <div className={styles.list}>
          {items.map((item) => (
            <NavSection key={item.href} item={item} className={styles.link} />
          ))}
        </div>
      </nav>
      <Contents id={`${id}-contents`} groups={groups} placed="menu" />
    </div>
  );
}
