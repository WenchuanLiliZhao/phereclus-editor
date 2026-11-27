/* Notes.

   The marks a sheet numbers, and the notes it places beside them. A mark may carry a string of its own.
   A mark that carries none takes the next number, in the order the reading meets the marks. */

import { createContext } from "react";

/* One reading of the marks.

   The labels are what the marks show. The markup is what the sheet places beside them. */

export type NotesSnapshot = {
    html: string;
    labels: ReadonlyMap<string, string>;
};

const emptyLabels = new Map<string, string>();

export const emptyNotes: NotesSnapshot = { html: "", labels: emptyLabels };

/* The store.

   The sheet publishes a reading, and the marks draw the labels of the latest one. */

export type SheetNotesStore = {
    subscribe: (listener: () => void) => () => void;
    get: () => NotesSnapshot;
    publish: (next: NotesSnapshot) => void;
};

export const sheetNotes = createContext<SheetNotesStore | null>(null);

export function createSheetNotes(): SheetNotesStore {
    let snapshot = emptyNotes;
    const listeners = new Set<() => void>();
    return {
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        get() {
            return snapshot;
        },
        publish(next) {
            if (next.html === snapshot.html && sameLabels(next.labels, snapshot.labels)) return;
            snapshot = next;
            for (const listener of listeners) listener();
        },
    };
}

/* The reading.

   Only a mark of this flow is counted. A mark inside a sheet set within the flow belongs to that sheet. */

export function collectSheetNotes(flow: HTMLElement): NotesSnapshot {
    const buttons = [...flow.querySelectorAll<HTMLButtonElement>("button.fn-mark[data-note]")].filter(
        (button) => button.closest("[data-flow]") === flow,
    );
    const labels = new Map<string, string>();
    const parts: string[] = [];
    let count = 0;
    for (const button of buttons) {
        const manual = button.getAttribute("data-manual") ?? "";
        const label = manual || String(++count);
        const id = button.getAttribute("data-mark-id");
        if (id) labels.set(id, label);
        else writeLabel(button, label);
        parts.push(article(label, button));
    }
    return { html: parts.join(""), labels };
}

/* The label on a mark the sheet did not draw.

   A mark drawn by the sheet takes its label when it draws again. A mark written in the reading is given
   the label here, so the note can find it. */

function writeLabel(button: HTMLButtonElement, label: string) {
    const name = `Note ${label}`;
    if (button.textContent !== label) button.textContent = label;
    if (button.getAttribute("data-n") !== label) button.setAttribute("data-n", label);
    if (button.getAttribute("aria-label") !== name) button.setAttribute("aria-label", name);
}

/* The number.

   Two readings show the same labels when every mark keeps its string. */

function sameLabels(next: ReadonlyMap<string, string>, prev: ReadonlyMap<string, string>): boolean {
    if (next.size !== prev.size) return false;
    for (const [id, label] of next) if (prev.get(id) !== label) return false;
    return true;
}

/* The note.

   The markup the sheet places beside the mark. A blank line parts two paragraphs of the text. */

function article(label: string, button: HTMLButtonElement): string {
    const safe = escapeAttr(label);
    const text = button.getAttribute("data-note") ?? "";
    const body = button.hasAttribute("data-note-body")
        ? noteBody(button)
        : button.hasAttribute("data-note-html")
          ? text
          : paragraphs(text)
              .map((paragraph) => `<p>${escapeText(paragraph)}</p>`)
              .join("");
    return `<article class="fn" data-n="${safe}"><button type="button" class="fn__index" data-n="${safe}" aria-label="Note ${safe}">${safe}</button><div class="fn__text">${body}</div></article>`;
}

/* The body of a mark.

   A mark whose note is written as elements keeps that note in the hidden span that follows it.
   Where the note is divided into paragraphs, each one is placed as a paragraph. */

function noteBody(button: HTMLButtonElement): string {
    const host = button.nextElementSibling;
    if (!host?.hasAttribute("data-note-body")) return "<p></p>";
    const html = host instanceof HTMLTemplateElement ? templateHtml(host) : host.innerHTML;
    const probe = document.createElement("div");
    probe.innerHTML = html;
    const parts = [...probe.querySelectorAll(":scope > [data-note-paragraph]")];
    if (parts.length > 0) return parts.map((part) => `<p>${part.innerHTML}</p>`).join("");
    return `<p>${html}</p>`;
}

function templateHtml(host: HTMLTemplateElement): string {
    if (host.innerHTML.trim()) return host.innerHTML;
    const holder = document.createElement("div");
    holder.append(host.content.cloneNode(true));
    return holder.innerHTML;
}

function paragraphs(text: string): string[] {
    const out: string[] = [];
    let current = "";
    for (const line of text.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) {
            if (current) out.push(current);
            current = "";
            continue;
        }
        current = current ? `${current} ${trimmed}` : trimmed;
    }
    if (current) out.push(current);
    return out;
}

function escapeText(value: string): string {
    return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escapeAttr(value: string): string {
    return escapeText(value).replace(/"/g, "&quot;");
}
