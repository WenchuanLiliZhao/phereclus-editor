import { useEffect, useState } from "react";
import { EditorPage } from "./lab/editor-page.tsx";
import { FigurePage } from "./lab/figure-page.tsx";

function pathOf(hash: string): string {
  const path = hash.replace(/^#/, "");
  return path || "/editor";
}

export default function App() {
  const [path, setPath] = useState(() => pathOf(window.location.hash));

  useEffect(() => {
    const onHash = () => setPath(pathOf(window.location.hash));
    window.addEventListener("hashchange", onHash);
    if (!window.location.hash) window.location.hash = "#/editor";
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <>
      <nav>
        <a href="#/editor">Editor</a>
        <a href="#/figure">Figure</a>
      </nav>
      {path.startsWith("/figure") ? <FigurePage /> : <EditorPage />}
    </>
  );
}
