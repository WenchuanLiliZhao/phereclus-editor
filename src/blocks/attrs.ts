export function parseAttrs(raw: string | undefined): Record<string, string> {
  if (!raw) return {};
  const inner = raw.startsWith("{") && raw.endsWith("}") ? raw.slice(1, -1).trim() : raw.trim();
  if (!inner) return {};
  const attrs: Record<string, string> = {};
  const pattern = /([A-Za-z_][A-Za-z0-9_-]*)=(?:"([^"]*)"|([^\s"]+))/g;
  for (const match of inner.matchAll(pattern)) {
    const key = match[1];
    if (!key) continue;
    attrs[key] = match[2] ?? match[3] ?? "";
  }
  return attrs;
}

export function serializeAttrs(attrs: Record<string, string> | undefined): string {
  if (!attrs) return "";
  const parts = Object.entries(attrs).map(([key, value]) => {
    if (/^[^\s"]*$/.test(value)) return `${key}=${value}`;
    return `${key}="${value.replaceAll('"', "")}"`;
  });
  return parts.length === 0 ? "" : `{${parts.join(" ")}}`;
}
