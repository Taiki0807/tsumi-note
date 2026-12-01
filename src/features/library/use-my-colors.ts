import { useCallback, useState } from 'react';

import { useRepositories } from '@/db/database-provider';
import {
  addMyColor,
  canRemoveMyColor,
  customColorsOf,
  mergeMyColors,
  MY_COLORS_SETTING_KEY,
  parseMyColors,
  removeMyColor,
  serializeMyColors,
} from '@/domain/my-colors';

/** マイカラー for the folder color picker: device-local picked colors + custom colors of live folders. */
export function useMyColors() {
  const repos = useRepositories();
  const read = useCallback(() => {
    // Newest folder first.
    const used = customColorsOf(
      repos.folders
        .list()
        .map((f) => f.color)
        .reverse(),
    );
    return { picked: parseMyColors(repos.settings.get(MY_COLORS_SETTING_KEY)), used };
  }, [repos]);
  const [state, setState] = useState(read);

  const add = useCallback(
    (color: string) => {
      const { used } = read();
      const picked = addMyColor(parseMyColors(repos.settings.get(MY_COLORS_SETTING_KEY)), used, color);
      repos.settings.set(MY_COLORS_SETTING_KEY, serializeMyColors(picked));
      setState({ picked, used });
    },
    [repos, read],
  );

  const remove = useCallback(
    (color: string) => {
      const { picked, used } = read();
      if (!canRemoveMyColor(used, color)) return;
      repos.settings.set(MY_COLORS_SETTING_KEY, serializeMyColors(removeMyColor(picked, color)));
      setState({ picked: removeMyColor(picked, color), used });
    },
    [repos, read],
  );

  return {
    myColors: mergeMyColors(state.picked, state.used),
    /** Colors live folders use: shown but not removable. */
    lockedColors: state.used,
    addMyColor: add,
    removeMyColor: remove,
  };
}
