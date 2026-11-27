/* Basic layout.

   The frame that holds documents: a bar, the contents, the reading, and the aside.
   The bar stays put. On a wide frame the contents stand before the reading and the aside after it, and each scrolls on its own,
   unless the frame is given as one that does not scroll. The reader may drag the rule at the end of the contents.
   The frame that holds the window keeps that width, and a double press returns the pane to the width it opened at.
   A page opens at the top of the reading. That frame keeps the place in the column for the open address, and a reload of that address returns to it. Opening another address returns to the top.
   On a narrow frame the sections leave the bar and the contents leave the row, and a menu in the bar opens both over the reading.
   The aside leaves the row too, and a control at the end of the bar opens it over the reading.
   It does not know the guide. A site gives it a name, its items, its contents, what stands at the end of the bar, and the footer.
   A page gives it the aside, by writing an Aside among its matter. The children are the page and nothing else.
   A word of the reading is not broken with a hyphen unless the frame is asked. A long word may still break, as the document breaks it.
   The bar is the anchor of the frame. Its padding is a step of space, and it is the inset of the frame.
   The line's inset is the inset of the medium control, and the pane subtracts that inset from the frame inset.
   The contents take their start from it, and at the end of the pane they keep the step the lines leave for the rule.
   The aside and the menu take the padding.
   Nothing is measured to move the bar. */

import { useCallback, useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router";
import { FrameView, useViewBand } from "../../style/view";
import { AsideColumn } from "./aside";
import { AsideSlotContext } from "./aside/slot";
import { Contents, type ContentsGroup } from "./contents";
import { contentsPaneStyle } from "./contents/pane";
import { Menu } from "./menu";
import { Pane } from "./pane";
import { Nav, type NavItem } from "./nav";
import { Reading } from "./reading";
import shell from "./s.module.scss";

export type { NavItem as BasicLayoutItem } from "./nav";
export { Aside } from "./aside";
export { Contents } from "./contents";
export type { ContentsEntry as BasicLayoutEntry, ContentsGroup as BasicLayoutGroup } from "./contents";
export { Pane, PaneGroup } from "./pane";
export type { PaneProps, PaneGroupHeading, PaneGroupProps } from "./pane";

/* What the frame is given.

   The name returns to the opening of the site, and a mark the site gives is shown in its place. The items open its sections, and the contents list the
   pages of the open section. The end of the bar holds what the site adds there. The footer closes the page, in the reading.
   A frame that holds the window is the frame of the page; any other stands bounded by its parent.
   A frame that does not scroll leaves the wheel to whatever holds it.
   A frame breaks a word with a hyphen only when it is asked. */

type BasicLayoutProps = {
  name: { title: string; href: string; mark?: ReactNode };
  items: NavItem[];
  contents?: ContentsGroup[];
  end?: ReactNode;
  footer?: ReactNode;
  holdsWindow?: boolean;
  unscrollable?: boolean;
  hyphenate?: boolean;
  children: ReactNode;
};

/* A panel a narrow frame opens over the reading. At most one is open. */

type Panel = "menu" | "aside";

/* The frame.

   A panel is closed until it is opened, and it closes when the address changes or the frame is no longer narrow.
   Contents with no entry show no pane, and a page that writes no Aside shows no column at the end.
   The landmarks of a page are drawn only by the frame that holds the window. */

export function BasicLayout({ name, items, contents = [], end, footer, holdsWindow = false, unscrollable = false, hyphenate = false, children }: BasicLayoutProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [asideLabel, setAsideLabel] = useState<string | null>(null);
  const [asideNode, setAsideNode] = useState<HTMLDivElement | null>(null);
  const frame = useViewBand(node);
  const contentsId = useId();
  const menuId = useId();
  const asideId = useId();
  const { pathname } = useLocation();
  const narrow = frame.band.split(" ").includes("narrow");
  const hasContents = contents.some((group) => group.entries.length > 0);
  const [closedFor, setClosedFor] = useState({ pathname, narrow });
  if (closedFor.pathname !== pathname || closedFor.narrow !== narrow) {
    setClosedFor({ pathname, narrow });
    setPanel(null);
  }
  const menuShown = narrow && panel === "menu";
  const asideShown = narrow && panel === "aside" && asideLabel !== null;
  const ReadingTag = holdsWindow ? "main" : "div";

  const claim = useCallback((label: string) => {
    setAsideLabel(label);
    return () => setAsideLabel((current) => (current === label ? null : current));
  }, []);
  const slot = useMemo(() => ({ node: asideNode, claim }), [asideNode, claim]);

  useEffect(() => {
    if (!menuShown && !asideShown) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setPanel(null);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuShown, asideShown]);

  function toggle(which: Panel) {
    setPanel((open) => (open === which ? null : which));
  }

  return (
    <FrameView.Provider value={frame}>
      <AsideSlotContext.Provider value={slot}>
        <div
          ref={setNode}
          className={shell.shell}
          style={contentsPaneStyle}
          data-frame={frame.band}
          data-holds-window={holdsWindow ? "" : undefined}
          data-unscrollable={unscrollable ? "" : undefined}
          data-hyphenate={hyphenate ? "" : undefined}
        >
          <Nav
            name={name.title}
            mark={name.mark}
            href={name.href}
            items={items}
            end={end}
            menu={narrow ? { id: menuId, open: menuShown, onToggle: () => toggle("menu") } : null}
            aside={narrow && asideLabel !== null ? { id: asideId, label: asideLabel, open: asideShown, onToggle: () => toggle("aside") } : null}
            onNavigate={() => setPanel(null)}
          />
          <div className={shell.main}>
            {hasContents && !narrow ? (
              <Pane id={contentsId} label="Contents" storageKey={holdsWindow ? "phereclus.contents-width" : null} unscrollable={unscrollable}>
                <Contents id={`${contentsId}-list`} groups={contents} />
              </Pane>
            ) : null}
            <ReadingTag className={shell.reading} inert={menuShown || asideShown ? true : undefined}>
              <Reading unscrollable={unscrollable} holdsWindow={holdsWindow} footer={footer}>{children}</Reading>
              {asideLabel !== null && !narrow ? (
                <AsideColumn id={asideId} label={asideLabel} placed="pane" unscrollable={unscrollable} ref={setAsideNode} />
              ) : null}
            </ReadingTag>
            {menuShown ? <Menu id={menuId} items={items} groups={contents} unscrollable={unscrollable} onClose={() => setPanel(null)} /> : null}
            {asideShown && asideLabel !== null ? (
              <AsideColumn id={asideId} label={asideLabel} placed="panel" unscrollable={unscrollable} ref={setAsideNode} />
            ) : null}
          </div>
        </div>
      </AsideSlotContext.Provider>
    </FrameView.Provider>
  );
}
