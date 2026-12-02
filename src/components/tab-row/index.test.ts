/**
 * A drag along the row moves a tab. A press that does not travel, and Escape, leave the order.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, test } from "vitest";
import { TabRow } from "./index.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function box(left: number, width: number): DOMRect {
    return new DOMRect(left, 0, width, 28);
}

function mount(onActivate: (id: string) => void, onReorder: (id: string, toIndex: number) => void, onClose: (id: string) => void) {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() => {
        root.render(
            createElement(TabRow, {
                tabs: [
                    { id: "a", title: "Draft" },
                    { id: "b", title: "Notes" },
                    { id: "c", title: "Overview" },
                ],
                activeId: "a",
                label: "Open pages",
                onActivate,
                onClose,
                onReorder,
            }),
        );
    });
    const row = host.querySelector<HTMLElement>("[role='tablist']");
    const tabs = [...host.querySelectorAll<HTMLElement>("[role='tab']")];
    if (!row || tabs.length !== 3) throw new Error("The row did not render three tabs.");
    row.getBoundingClientRect = () => box(0, 400);
    const places = [80, 160, 240];
    tabs.forEach((tab, index) => {
        const left = places[index] ?? 0;
        tab.getBoundingClientRect = () => box(left, 40);
    });
    return { host, root, row, tabs };
}

function pointer(type: string, clientX: number, clientY = 10): PointerEvent {
    return new PointerEvent(type, { bubbles: true, button: 0, clientX, clientY, pointerId: 1 });
}

describe("TabRow", () => {
    let root: Root | null = null;
    let host: HTMLElement | null = null;

    afterEach(() => {
        act(() => root?.unmount());
        host?.remove();
        root = null;
        host = null;
    });

    test("moves a tab when the pointer passes another tab's centre", async () => {
        const activated: string[] = [];
        const moved: string[] = [];
        const view = mount(
            (id) => activated.push(id),
            (id, toIndex) => moved.push(`${id}:${toIndex}`),
            () => undefined,
        );
        root = view.root;
        host = view.host;
        const carried = view.tabs[2];
        if (!carried) throw new Error("The third tab is missing.");

        await act(async () => {
            carried.dispatchEvent(pointer("pointerdown", 260));
            window.dispatchEvent(pointer("pointermove", 50));
        });
        expect(carried.getAttribute("data-source")).toBe("true");
        expect(view.tabs[0]?.getAttribute("data-insert")).toBe("before");
        const ghost = document.querySelector<HTMLElement>("[data-tab-ghost]");
        expect(ghost?.textContent).toContain("Overview");
        expect(ghost?.style.left).toBe("30px");
        expect(ghost?.style.top).toBe("0px");
        expect(moved).toEqual([]);

        await act(async () => {
            window.dispatchEvent(pointer("pointerup", 50));
            carried.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        expect(moved).toEqual(["c:0"]);
        expect(activated).toEqual(["c"]);
        expect(view.row.getAttribute("data-dragging")).toBeNull();
        expect(document.querySelector("[data-tab-ghost]")).toBeNull();
    });

    test("a press that stays put selects the tab and does not move it", async () => {
        const activated: string[] = [];
        const moved: string[] = [];
        const view = mount(
            (id) => activated.push(id),
            (id, toIndex) => moved.push(`${id}:${toIndex}`),
            () => undefined,
        );
        root = view.root;
        host = view.host;
        const notes = view.tabs[1];
        if (!notes) throw new Error("The second tab is missing.");

        await act(async () => {
            notes.dispatchEvent(pointer("pointerdown", 180));
            window.dispatchEvent(pointer("pointermove", 182));
            window.dispatchEvent(pointer("pointerup", 182));
            notes.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        expect(moved).toEqual([]);
        expect(activated).toEqual(["b"]);
    });

    test("Escape leaves the order as it was", async () => {
        const activated: string[] = [];
        const moved: string[] = [];
        const view = mount(
            (id) => activated.push(id),
            (id, toIndex) => moved.push(`${id}:${toIndex}`),
            () => undefined,
        );
        root = view.root;
        host = view.host;
        const carried = view.tabs[2];
        if (!carried) throw new Error("The third tab is missing.");

        await act(async () => {
            carried.dispatchEvent(pointer("pointerdown", 260));
            window.dispatchEvent(pointer("pointermove", 50));
            window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
            window.dispatchEvent(pointer("pointerup", 50));
            carried.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        expect(moved).toEqual([]);
        expect(activated).toEqual([]);
        expect(view.row.getAttribute("data-dragging")).toBeNull();
        expect(document.querySelector("[data-tab-ghost]")).toBeNull();
    });

    test("a press on Close does not drag the tab", async () => {
        const moved: string[] = [];
        const closed: string[] = [];
        const view = mount(
            () => undefined,
            (id, toIndex) => moved.push(`${id}:${toIndex}`),
            (id) => closed.push(id),
        );
        root = view.root;
        host = view.host;
        const button = view.tabs[1]?.querySelector("button");
        if (!button) throw new Error("The close button is missing.");

        await act(async () => {
            button.dispatchEvent(pointer("pointerdown", 180));
            window.dispatchEvent(pointer("pointermove", 50));
            window.dispatchEvent(pointer("pointerup", 50));
            button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        expect(moved).toEqual([]);
        expect(closed).toEqual(["b"]);
    });
});
