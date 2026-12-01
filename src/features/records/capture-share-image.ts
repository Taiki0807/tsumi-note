import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { SHARE_IMAGE, shareImagePixelHeight } from './share-model';

/** Measured height (pt) of the share view; its height follows the content. */
function measureHeight(node: HostInstance): Promise<number> {
  return new Promise((resolve, reject) => {
    node.measure((_x, _y, _w, height) => {
      if (height > 0) resolve(height);
      else reject(new Error('share view has no height'));
    });
  });
}

/** Captures only the off-screen share view (not the whole screen) as a PNG in the temp directory; returns its file URI. */
export async function captureShareImage(ref: RefObject<HostInstance | null>): Promise<string> {
  if (!ref.current) throw new Error('share view is not mounted');
  const height = await measureHeight(ref.current);
  return captureRef(ref, {
    format: 'png',
    result: 'tmpfile',
    width: SHARE_IMAGE.pixelWidth,
    height: shareImagePixelHeight(height),
  });
}
