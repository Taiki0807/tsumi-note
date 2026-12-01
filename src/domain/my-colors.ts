import { normalizeHexColor } from '@/design';

/**
 * マイカラー: custom folder colors (`#RRGGBB`) chosen with the system color picker. Two sources are merged:
 * (a) colors picked on this device — stored newest first in the device-local `settings` row `folder.myColors`
 *     (not synced), (b) custom colors used by live folders (these arrive through sync from other devices).
 */
export const MY_COLORS_SETTING_KEY = 'folder.myColors';

/** Most colors shown. Older picked colors (a) go first; colors a folder uses (b) are never dropped. */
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

/** Custom colors used by the given folder `color` values (newest first as given), de-duplicated. */
export function customColorsOf(folderColors: readonly (string | null | undefined)[]): string[] {
  return unique(folderColors.map((c) => normalizeHexColor(c)));
}

/** What the palette shows: picked colors (a) first, then folder colors (b) not already listed. */
export function mergeMyColors(picked: readonly string[], used: readonly string[]): string[] {
  return unique([...picked, ...used]);
}

/**
 * Picks `color`: it goes to the front of (a) (a repeated color moves instead of duplicating). While the merged list
 * exceeds the limit, the oldest picked color that no folder uses is dropped.
 */
export function addMyColor(picked: readonly string[], used: readonly string[], color: string): string[] {
  const added = normalizeHexColor(color);
  if (!added) return [...picked];
  const next = [added, ...picked.filter((c) => c !== added)];
  while (mergeMyColors(next, used).length > MY_COLOR_LIMIT) {
    let drop = -1;
    for (let i = next.length - 1; i > 0; i--) {
      if (!used.includes(next[i]!)) {
        drop = i;
        break;
      }
    }
    if (drop < 0) break;
    next.splice(drop, 1);
  }
  return next;
}

/** Folder-used colors cannot be removed (the folder would keep showing it anyway); others can. */
export function canRemoveMyColor(used: readonly string[], color: string): boolean {
  return !used.includes(color);
}

export function removeMyColor(picked: readonly string[], color: string): string[] {
  return picked.filter((c) => c !== color);
}
