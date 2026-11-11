import type { BlockProps } from "./types.ts";

const tones = ["note", "warning"] as const;

export function Callout({
  state,
  tone,
  onTone,
  children,
}: BlockProps & {
  tone: (typeof tones)[number];
  onTone?: (tone: (typeof tones)[number]) => void;
}) {
  return (
    <aside className={`block callout ${state}`} data-testid={`callout-${state}`} data-tone={tone}>
      <p className="block-label">Callout</p>
      {state === "error" ? <p>Missing tone.</p> : <div>{children}</div>}
      {state === "editing" ? (
        <label>
          Tone
          <select
            aria-label="Callout tone"
            value={tone}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "note" || next === "warning") onTone?.(next);
            }}
          >
            {tones.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>{tone}</p>
      )}
    </aside>
  );
}
