/**
 * An edit that is open in the editor and not yet in the document.
 * The window asks for it before writing a waiting body, and abandons it
 * when the page is about to be deleted.
 */

type Session = {
  commit: () => void;
  abandon: () => void;
};

let session: Session | null = null;

export function bindPendingEdit(next: Session | null) {
  session = next;
}

export function commitPendingEdit() {
  session?.commit();
}

export function abandonPendingEdit() {
  session?.abandon();
}
