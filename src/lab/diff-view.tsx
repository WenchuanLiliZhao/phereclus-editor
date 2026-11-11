import { diffLines } from "diff";

export function DiffView({ before, after }: { before: string; after: string }) {
  if (before === after) {
    return <p data-testid="diff-same">No difference.</p>;
  }
  const parts = diffLines(before, after);
  return (
    <pre data-testid="diff" className="diff">
      {parts.map((part, index) => {
        const mark = part.added ? "+" : part.removed ? "-" : " ";
        const className = part.added ? "add" : part.removed ? "del" : "";
        return (
          <span key={index} className={className}>
            {part.value
              .split("\n")
              .filter((line, lineIndex, all) => lineIndex < all.length - 1 || line !== "")
              .map((line) => `${mark} ${line}`)
              .join("\n")}
            {part.value.endsWith("\n") ? "\n" : ""}
          </span>
        );
      })}
    </pre>
  );
}
