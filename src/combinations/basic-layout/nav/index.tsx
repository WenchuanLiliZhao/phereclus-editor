/* Navigation.

   The bar at the top of the frame. It names the site and opens its sections.
   On a wide frame the sections stand in the bar. On a narrow frame they leave it,
   and a menu control opens them. Whatever the site adds stands at the end. */

import { useLayoutEffect, useState, type ReactNode } from "react";
import { Menu, PanelRight } from "lucide-react";
import { Link } from "react-router";
import { Button } from "../../../components/button";
import { writeMarkRoom } from "./room";
import styles from "./s.module.scss";

/* An item.

   A section the bar opens by name. The item of the open section is marked. */

export type NavItem = {
  href: string;
  title: string;
  current: boolean;
};

/* The menu control.

   Given only on a narrow frame, where the sections have left the bar. It names the panel it opens. */

type NavMenu = {
  id: string;
  open: boolean;
  onToggle: () => void;
};

/* The aside control.

   Given only on a narrow frame whose page writes an aside, which has then left the row. It carries the aside's name
   and names the panel it opens. */

type NavAside = NavMenu & {
  label: string;
};

/* What the bar is given. */

type NavProps = {
  name: string;
  mark?: ReactNode;
  href: string;
  items: NavItem[];
  end?: ReactNode;
  menu: NavMenu | null;
  aside?: NavAside | null;
  onNavigate?: () => void;
};

/* One section.

   A medium control. The open section is the current page of the bar.
   The bar and the menu both draw it, and the menu may add a class of its own. */

export function NavSection({ item, className }: { item: NavItem; className?: string }) {
  const names = [styles.item, className].filter(Boolean).join(" ");
  return (
    <Button
      as={Link}
      to={item.href}
      variant="ghost"
      size="medium"
      className={names}
      aria-current={item.current ? "page" : undefined}
    >
      {item.title}
    </Button>
  );
}

/* The room between the sections.

   It follows the room from the mark to the first section. The face is read again when the bar changes size,
   a face loads, or the mark loads. */

function useMarkRoom(bar: HTMLElement | null, key: string) {
  useLayoutEffect(() => {
    if (!bar) return;
    let alive = true;
    const apply = () => {
      if (alive) writeMarkRoom(bar);
    };
    apply();
    const observer = new ResizeObserver(apply);
    observer.observe(bar);
    const image = bar.querySelector("img");
    image?.addEventListener("load", apply);
    void document.fonts?.ready.then(apply);
    return () => {
      alive = false;
      observer.disconnect();
      image?.removeEventListener("load", apply);
    };
  }, [bar, key]);
}

/* The bar.

   The name stays, and returns to the opening of the site. A mark the site gives is shown in its place,
   and the name is then the label of the link.
   The sections stand after the name, unless the menu control has taken their place.
   The aside control stands at the end, before what the site adds there. */

export function Nav({ name, mark, href, items, end, menu, aside = null, onNavigate }: NavProps) {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const key = `${menu ? "menu" : "sections"}\n${items.map((item) => item.title).join("\n")}`;
  useMarkRoom(bar, key);

  return (
    <header ref={setBar} className={styles.nav}>
      <div className={styles.start}>
        <Link
          className={styles.name}
          to={href}
          aria-label={mark ? name : undefined}
          data-mark={mark ? "" : undefined}
          onClick={onNavigate}
        >
          {mark ?? name}
        </Link>
        {menu ? (
          <Button
            variant="ghost"
            size="medium"
            startIcon={Menu}
            aria-expanded={menu.open}
            aria-controls={menu.id}
            onClick={menu.onToggle}
          >
            Menu
          </Button>
        ) : (
          <nav className={styles.items} aria-label="Sections">
            {items.map((item) => (
              <NavSection key={item.href} item={item} />
            ))}
          </nav>
        )}
      </div>
      {end || aside ? (
        <div className={styles.end}>
          {aside ? (
            <Button
              variant="ghost"
              size="medium"
              startIcon={PanelRight}
              aria-expanded={aside.open}
              aria-controls={aside.id}
              onClick={aside.onToggle}
            >
              {aside.label}
            </Button>
          ) : null}
          {end}
        </div>
      ) : null}
    </header>
  );
}
