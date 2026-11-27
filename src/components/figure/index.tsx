/* Figure.

   A figure set apart from the reading: its matter, and a caption under it.
   A plate with no edge of its own is framed: the figure draws one edge and the inset of the article.
   The border and the inset follow that edge when they are not given, and either may be given on its own.
   Matter that brings an edge of its own, such as a region on its ground or a drawing with its own border,
   is given the edge `own`, and the figure then draws none, so that two edges never stand together.
   A formula in the flow, or a row of controls, is given the edge `none`:
   the figure draws no edge and no inset, and the matter begins where the reading begins.
   The caption draws no rule; the edge of the matter, or the room under it, already parts the two.
   The matter is any node. The caption is running matter, and it may hold emphasis and a formula given as its markup.
   The formula is set in the formula face of the sheet.
   A strip of controls may stand inside the frame, on one side of the plate. The strip is given as a node.
   The top and the bottom are a row in the flow. The start and the end are a column in the band beside a centered
   drawing, and a column the band cannot hold is set along the bottom. With no strip, the matter is the plate alone. */

import { Children, Fragment, isValidElement, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import "../../combinations/sheet/markup/math/mjx.css";
import { ControlPanel, type ControlPlace } from "./subcomponent/control-panel";
import { bandFolds } from "./band";
import styles from "./s.module.scss";

export type { ControlPlace } from "./subcomponent/control-panel";

/* What the figure is given.

   The edge says whether the figure frames its matter. The span says whether it bleeds.
   The border and the padding follow the edge when they are left unset. */

type FigureProps = {
    caption?: ReactNode;
    edge?: "frame" | "own" | "none";
    /* Departs from the spec. The edge sets the border and the inset together. Either may be set alone. A rule inside the spec would give the figure one edge, and the inset would follow it. */
    border?: boolean;
    padding?: boolean;
    span?: "nine" | "bleed";
    /* The controls, and the side of the plate they stand on. The bottom is the side when none is given. */
    controls?: ReactNode;
    controlsPlace?: ControlPlace;
    id?: string;
    className?: string;
    children: ReactNode;
};

/* The nodes a strip would hold.

   A fragment is opened, so the nodes inside it are the ones that are judged. */

function opened(controls: ReactNode): ReactNode[] {
    return Children.toArray(controls).flatMap((node) => {
        if (isValidElement<{ children?: ReactNode }>(node) && node.type === Fragment) return opened(node.props.children);
        return [node];
    });
}

/* Whether the strip is drawn.

   The strip is drawn when it holds a control. An empty node is the same as no strip. */

function given(controls: ReactNode): boolean {
    return opened(controls).some((node) => {
        if (typeof node === "string") return node.trim() !== "";
        return true;
    });
}

/* The figure.

   A figure with no edge keeps to the nine cells unless a span is given.
   A plate bleeds unless it is asked to keep to the nine. */

export function Figure({
    caption,
    edge = "frame",
    border,
    padding,
    span,
    controls,
    controlsPlace = "bottom",
    id,
    className,
    children,
}: FigureProps) {
    const place = span ?? (edge === "none" ? "nine" : "bleed");
    const framed = edge === "frame";
    const drawBorder = border ?? framed;
    const drawPadding = padding ?? framed;
    const hasControls = given(controls);
    const side = hasControls && (controlsPlace === "start" || controlsPlace === "end");
    const matterRef = useRef<HTMLDivElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const [folded, setFolded] = useState(false);

    useLayoutEffect(() => {
        if (!hasControls || (controlsPlace !== "start" && controlsPlace !== "end")) return;
        const matter = matterRef.current;
        const panel = panelRef.current;
        if (!matter || !panel) return;

        const read = () => {
            const next = bandFolds(matter, panel, controlsPlace);
            setFolded((current) => (current === next ? current : next));
        };
        read();
        const observer = new ResizeObserver(read);
        observer.observe(matter);
        observer.observe(panel);
        return () => observer.disconnect();
    }, [hasControls, controlsPlace]);

    const resolved: ControlPlace = side && folded ? "bottom" : controlsPlace;
    const panel = hasControls ? (
        <ControlPanel ref={panelRef} place={resolved} className={styles.controls}>
            {controls}
        </ControlPanel>
    ) : null;

    return (
        <figure
            id={id}
            className={className ? `${styles.figure} ${className}` : styles.figure}
            data-span={place === "bleed" ? "bleed" : undefined}
            data-isolated=""
        >
            <div
                ref={matterRef}
                className={styles.matter}
                data-edge={edge}
                data-border={drawBorder ? "" : undefined}
                data-padding={drawPadding ? "" : undefined}
                data-controls={hasControls ? resolved : undefined}
            >
                {resolved === "top" ? panel : null}
                {children}
                {hasControls && resolved !== "top" ? panel : null}
            </div>
            {caption ? <figcaption className={styles.caption}>{caption}</figcaption> : null}
        </figure>
    );
}
