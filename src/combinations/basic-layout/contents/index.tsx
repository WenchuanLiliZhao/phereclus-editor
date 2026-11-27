/* Contents.

   The contents of the open section, in groups.
   The pane scrolls them, unless the pane is one that does not scroll. In the menu the panel scrolls them.
   A line's inset is the inset of the medium control. A nested line begins one step further in. */

import type { ReactNode } from "react";
import { Link } from "react-router";
import { PaneGroup } from "../pane";
import paneStyles from "../pane/s.module.scss";
import styles from "./s.module.scss";

/* One line of the contents.

   A line may hold further lines. They are the pages of the page the line opens.
   A line may be given a node at its end. The contents place it, and they do not decide what it is. */

export type ContentsEntry = {
  href: string;
  title: string;
  current: boolean;
  end?: ReactNode;
  entries?: ContentsEntry[];
};

/* A group of the contents.

   A group without a label stands first and carries no heading. */

export type ContentsGroup = {
  label: string | null;
  entries: ContentsEntry[];
};

/* Where the contents stand.

   The pane is the column beside the reading. The menu is the panel a narrow frame opens. */

type ContentsPlace = "pane" | "menu";

/* What the contents are given.

   The id names the list. The label of each group is named from the group itself. */

type ContentsProps = {
  id: string;
  groups: ContentsGroup[];
  placed?: ContentsPlace;
};

/* The label over a list in the frame.

   Quieter than the lines under it.
   It has no edge, so its word begins where the word of a line begins.
   In a group the pane sets that inset. Outside a group the menu corrects the start. */

export function ListLabel({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p className={paneStyles.label} id={id}>
      {children}
    </p>
  );
}

/* A line.

   The row is the hit and the ground. The open page is marked on the whole row.
   A node given to the line stands at its end.
   Further lines, where the line holds any, follow it. */

function ContentsLink({ href, title, current, end }: ContentsEntry) {
  return (
    <Link className={styles.link} to={href} aria-current={current ? "page" : undefined} data-line="">
      <span className={styles.chip}>{title}</span>
      {end ? (
        <span className={styles.end} data-end="">
          {end}
        </span>
      ) : null}
    </Link>
  );
}

/* The lines of a group.

   A line that holds further lines lists them under itself. */

function ContentsItems({ entries }: { entries: ContentsEntry[] }) {
  return (
    <ol className={styles.list}>
      {entries.map((entry) => (
        <li key={entry.href}>
          <ContentsLink href={entry.href} title={entry.title} current={entry.current} end={entry.end} />
          {entry.entries && entry.entries.length > 0 ? <ContentsItems entries={entry.entries} /> : null}
        </li>
      ))}
    </ol>
  );
}

/* The contents.

   Each group opens with its label, and the open page is marked. Contents with no entry draw nothing.
   The pane draws the scroll, the width, and the rule. The menu draws neither, and the panel already has the padding of the bar. */

export function Contents({ id, groups, placed = "pane" }: ContentsProps) {
  if (!groups.some((group) => group.entries.length > 0)) return null;
  return (
    <nav className={styles.root} id={id} aria-label="Contents" data-placed={placed}>
      {groups.map((group, index) => (
        <PaneGroup key={group.label ?? index} label={group.label ?? undefined}>
          <ContentsItems entries={group.entries} />
        </PaneGroup>
      ))}
    </nav>
  );
}
