import { normalizeHexColor } from '@/design';

/**
 * マイカラー: custom folder colors (`#RRGGBB`) the user saved explicitly with 「マイカラーに保存」. Stored newest
 * first in the device-local `settings` row `folder.myColors` (not synced). Colors folders use are NOT merged in.
 */
export const MY_COLORS_SETTING_KEY = 'folder.myColors';

/** Most colors kept. Saving one more replaces the oldest. */
export const MY_COLOR_LIMIT = 12;

function unique(colors: readonly (string | null)[]): string[] {
  const out: string[] = [];
  for (const c of colors) if (c && !out.includes(c)) out.push(c);
  return out;
}

/** Normalized (`#RRGGBB`), de-duplicated list from the stored JSON; anything malformed is ignored. */
export function parseMyColors(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? unique(parsed.map((c) => normalizeHexColor(c))) : [];
  } catch {
    return [];
  }
}

export function serializeMyColors(colors: readonly string[]): string {
  return JSON.stringify(colors);
}

/**
 * Saves `color` at the front (a repeated color moves instead of duplicating). Over the limit, the oldest
 * color is dropped.
 */
export function addMyColor(saved: readonly string[], color: string): string[] {
  const added = normalizeHexColor(color);
  if (!added) return [...saved];
  return [added, ...saved.filter((c) => c !== added)].slice(0, MY_COLOR_LIMIT);
}

export function removeMyColor(saved: readonly string[], color: string): string[] {
  return saved.filter((c) => c !== color);
}
