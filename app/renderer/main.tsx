/**
 * The renderer entry. It mounts the product shell and the styles the editor needs.
 */

import { createRoot } from "react-dom/client";
import "katex/dist/katex.min.css";
import "phereclus/style.css";
import { Shell } from "./shell.tsx";
import "./global.scss";

const root = document.getElementById("root");
if (root instanceof HTMLElement) {
  createRoot(root).render(<Shell />);
}
