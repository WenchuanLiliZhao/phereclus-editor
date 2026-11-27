/* Masthead.

   The opening of a sheet. The name of the document stands over the title and the deck when the document gives one,
   and the line of the record closes the opening under the deck. A document that names its author opens a byline
   there instead: the name before the record in one row, or over it, after a portrait when there is one. The opening
   sets the line
   and its parts; the document chooses what stands in it. An opening given no name draws no bar, and the title is the
   first ink. The opening stands at one room above and below, read from the ink. */

import { isValidElement, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { Link } from "react-router";
import { writePortrait } from "./portrait";
import { writeRecord } from "./record";
import { writeOpeningRoom } from "./room";
import styles from "./s.module.scss";

/* What the opening is given.

   The record is a run of items, in the order the document gives them, each a word or a few in the ink of the line,
   or a word on a ground, such as a pill. The opening parts two words with a dot, and a ground is parted by its own
   edge; an item does not write a separator of its own. An opening given no item draws no line.
   The byline is the author, given apart from the record because it is not one of its items. It stands in a row with
   the record unless it is asked to stand over it. */

export type BylineArrangement = "row" | "stack";

type MastheadProps = {
  name?: ReactNode;
  title: ReactNode;
  deck?: ReactNode;
  byline?: ReactNode;
  bylineArrangement?: BylineArrangement;
  record?: ReactNode[];
};

/* The date.

   It is written in the language of the document, as the sheet prints a date. */

export function MastheadDate({ date, locale = "en-GB" }: { date: Date; locale?: string }) {
  const written = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(date);
  return <time dateTime={date.toISOString().slice(0, 10)}>{written}</time>;
}

/* The byline.

   The name of the author, after a portrait when there is one. The opening places the portrait beside the name and
   the line of the record. It is not read aloud, because the name beside it says who it is. An address, when one is
   given, makes the portrait and the name one link. Why the name rises over the record, how far it may, and how the
   portrait is sized and placed in each arrangement are set out on the Rank page of the guide,
   `src/page-collections/guide/optical/pages/rank`. */

export function MastheadByline({ name, portrait, href }: { name: ReactNode; portrait?: string; href?: string }) {
  const portraitNode = portrait ? <img className={styles.portrait} src={portrait} alt="" /> : null;
  if (!href) {
    return (
      <>
        {portraitNode}
        {name}
      </>
    );
  }
  return (
    <Link className={styles.link} to={href}>
      {portraitNode}
      {name}
    </Link>
  );
}

/* The lines the opening reads.

   The first ink of the opening, its last line, and, when it has a byline, the block of the byline with its two lines. */

type OpeningLines = {
  opening: RefObject<HTMLElement | null>;
  mark: RefObject<HTMLElement | null>;
  last: RefObject<HTMLElement | null>;
  byline: RefObject<HTMLDivElement | null>;
  author: RefObject<HTMLParagraphElement | null>;
  record: RefObject<HTMLParagraphElement | null>;
};

/* The room under the opening, the portrait of the byline, and the dots of the record.

   They are read again when the opening changes size and when the faces are ready. The portrait is placed first,
   because the room beside it decides where the record breaks; the dots are read after it, and neither they nor the
   portrait move the lines the room is read from. */

function useOpeningReading({ opening, mark, last, byline, author, record }: OpeningLines) {
  useLayoutEffect(() => {
    const node = opening.current;
    if (!node) return;
    let alive = true;
    const apply = () => {
      if (!alive) return;
      if (byline.current && author.current) writePortrait(byline.current, author.current, record.current);
      if (record.current) writeRecord(record.current, byline.current?.dataset.arrangement === "row" ? author.current : null);
      if (mark.current && last.current) writeOpeningRoom(node, mark.current, last.current);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(node);
    void document.fonts?.ready.then(apply);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [opening, mark, last, byline, author, record]);
}

/* The items of the record. */

function items(record: ReactNode[]) {
  return record.map((item, index) => (
    <span key={isValidElement(item) && item.key !== null ? item.key : index} className={styles.item}>{item}</span>
  ));
}

/* The opening.

   The last line of the opening is the line of the record, the name of the byline when the record is empty, or,
   when there is neither, the deck, or the title when the deck is not drawn. The room under the opening is read
   from that line. In a row the name and the record share one baseline, so either gives the same room. */

export function Masthead({ name, title, deck, byline, bylineArrangement = "row", record = [] }: MastheadProps) {
  const opening = useRef<HTMLElement>(null);
  const eyebrow = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const last = useRef<HTMLElement>(null);
  const signed = useRef<HTMLDivElement>(null);
  const author = useRef<HTMLParagraphElement>(null);
  const line = useRef<HTMLParagraphElement>(null);
  const given = record.filter((item) => item !== null && item !== undefined && item !== false);
  const hasByline = byline !== null && byline !== undefined && byline !== false;
  const hasDeck = deck !== undefined && deck !== null && deck !== false && deck !== "";
  useOpeningReading({ opening, mark: name ? eyebrow : heading, last, byline: signed, author, record: line });

  const setTitle = (node: HTMLHeadingElement | null) => {
    heading.current = node;
    if (!hasDeck && !hasByline && !given.length) last.current = node;
  };
  const setDeck = (node: HTMLParagraphElement | null) => {
    last.current = node;
  };
  const setAuthor = (node: HTMLParagraphElement | null) => {
    author.current = node;
    if (!given.length) last.current = node;
  };
  const setLine = (node: HTMLParagraphElement | null) => {
    line.current = node;
    last.current = node;
  };

  return (
    <header ref={opening} className={styles.masthead}>
      {name ? (
        <div className={styles.bar}>
          <div ref={eyebrow} className={styles.eyebrow}>{name}</div>
        </div>
      ) : null}
      <h1 ref={setTitle} className={styles.title}>{title}</h1>
      {hasDeck ? <p ref={hasByline || given.length ? undefined : setDeck} className={styles.deck}>{deck}</p> : null}
      {hasByline ? (
        <div ref={signed} className={styles.byline} data-arrangement={bylineArrangement}>
          <p ref={setAuthor} className={styles.author}>{byline}</p>
          {given.length ? <p ref={setLine} className={styles.record}>{items(given)}</p> : null}
        </div>
      ) : given.length ? (
        <p ref={setLine} className={styles.record}>{items(given)}</p>
      ) : null}
    </header>
  );
}
