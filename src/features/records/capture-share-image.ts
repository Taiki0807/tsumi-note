import { useCallback, useRef } from 'react';
import type { HostInstance, LayoutChangeEvent } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { shareImagePixelSize, type ShareFrameSize } from './share-model';

/**
 * Captures only the off-screen share view (not the whole screen) as a PNG in the temp directory; returns its file URI.
 *
 * `captureRef`'s `width` / `height` SCALE the output (they do not crop), so both come from the same `onLayout` size
 * of the frame multiplied by the same factor (3x): the aspect ratio of the image always equals the frame's.
 */
export async function captureShareImage(
  ref: { current: HostInstance | null },
  size: ShareFrameSize | null,
): Promise<string> {
  if (!ref.current) throw new Error('share view is not mounted');
  if (!size) throw new Error('share view has not been laid out');
  const { width, height } = shareImagePixelSize(size);
  return captureRef(ref, { format: 'png', result: 'tmpfile', width, height });
}

/** Ref + `onLayout` to give to the share view (week / day), and the `capture` for the 共有 button. */
export function useShareCapture() {
  const ref = useRef<HostInstance>(null);
  const size = useRef<ShareFrameSize | null>(null);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { width, height };
  }, []);
  const capture = useCallback(() => captureShareImage(ref, size.current), []);
  return { frameRef: ref, onLayout, capture };
}
