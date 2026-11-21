/**
 * The circle the editor draws.
 * The node stores the parameters. This file draws them and does not read the disk.
 */

const FULL_TURN = Math.PI * 2;

export const CIRCLE_KIND = "circle";

export const DEFAULT_TURNS = 0.125;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The turns of a circle this editor can draw. A version other than the one it draws is refused. */
export function circleTurns(value: unknown): number | null {
  if (value == null) return DEFAULT_TURNS;
  if (!isRecord(value)) return null;
  if ("version" in value && value.version !== 1) return null;
  const turns = value.turns === undefined ? DEFAULT_TURNS : value.turns;
  if (typeof turns !== "number" || !Number.isFinite(turns)) return null;
  return turns;
}

/** Draws the unit circle, its axes, and the point at `turns` of a turn. */
export function drawCircle(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  turns: number,
  ink: string,
  axis: string,
): void {
  context.clearRect(0, 0, width, height);
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.36;
  const reach = radius * 1.25;
  context.lineWidth = 1;
  context.strokeStyle = axis;
  context.beginPath();
  context.moveTo(cx - reach, cy);
  context.lineTo(cx + reach, cy);
  context.moveTo(cx, cy - reach);
  context.lineTo(cx, cy + reach);
  context.stroke();

  context.strokeStyle = ink;
  context.beginPath();
  context.arc(cx, cy, radius, 0, FULL_TURN);
  context.stroke();

  const angle = turns * FULL_TURN;
  const x = cx + radius * Math.cos(angle);
  const y = cy - radius * Math.sin(angle);
  context.beginPath();
  context.moveTo(cx, cy);
  context.lineTo(x, y);
  context.stroke();

  context.fillStyle = ink;
  context.beginPath();
  context.arc(cx, cy, Math.max(2, radius * 0.028), 0, FULL_TURN);
  context.fill();
  context.beginPath();
  context.arc(x, y, Math.max(2.5, radius * 0.035), 0, FULL_TURN);
  context.fill();
}
