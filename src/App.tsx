import { useEffect, useState } from "react";
import { BlocksPage } from "./lab/blocks-page.tsx";
import { ComparePage } from "./lab/compare-page.tsx";
import { FigurePage } from "./lab/figure-page.tsx";
import { RoundtripPage } from "./lab/roundtrip-page.tsx";

function pathOf(hash: string): string {
  const path = hash.replace(/^#/, "");
  return path || "/roundtrip";
}

export default function App() {
  const [path, setPath] = useState(() => pathOf(window.location.hash));

  useEffect(() => {
    const onHash = () => setPath(pathOf(window.location.hash));
    window.addEventListener("hashchange", onHash);
    if (!window.location.hash) window.location.hash = "#/roundtrip";
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <>
      <nav>
        <a href="#/roundtrip">Round trip</a>
        <a href="#/compare">Compare</a>
        <a href="#/blocks">Blocks</a>
        <a href="#/figure">Figure</a>
      </nav>
      {path.startsWith("/compare") ? (
        <ComparePage />
      ) : path.startsWith("/figure") ? (
        <FigurePage />
      ) : path.startsWith("/blocks") ? (
        <BlocksPage />
      ) : path.startsWith("/roundtrip") ? (
        <RoundtripPage />
      ) : (
        <p>Unknown page.</p>
      )}
    </>
  );
}
