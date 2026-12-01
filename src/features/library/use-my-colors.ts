import { useCallback, useState } from 'react';

import { useRepositories } from '@/db/database-provider';
import {
  addMyColor,
  MY_COLORS_SETTING_KEY,
  parseMyColors,
  removeMyColor,
  serializeMyColors,
} from '@/domain/my-colors';

/** マイカラー for the folder color picker: colors saved explicitly on this device (newest first). */
export function useMyColors() {
  const repos = useRepositories();
  const read = useCallback(() => parseMyColors(repos.settings.get(MY_COLORS_SETTING_KEY)), [repos]);
  const [myColors, setMyColors] = useState(read);

  const write = useCallback(
    (next: string[]) => {
      repos.settings.set(MY_COLORS_SETTING_KEY, serializeMyColors(next));
      setMyColors(next);
    },
    [repos],
  );
  const add = useCallback((color: string) => write(addMyColor(read(), color)), [read, write]);
  const remove = useCallback((color: string) => write(removeMyColor(read(), color)), [read, write]);

  return { myColors, addMyColor: add, removeMyColor: remove };
}
