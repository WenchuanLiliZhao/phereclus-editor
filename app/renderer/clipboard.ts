/**
 * Put text on the clipboard.
 * A window loaded from a file may have to copy through a selection.
 */

export async function copyText(text: string): Promise<void> {
  const clipboard = navigator.clipboard;
  if (clipboard !== undefined) {
    try {
      await clipboard.writeText(text);
      return;
    } catch {
      // The page refused the clipboard API. The selection below still copies.
    }
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "0";
  document.body.append(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}
