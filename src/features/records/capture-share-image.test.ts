import { captureRef } from 'react-native-view-shot';

import { captureShareImage } from './capture-share-image';

jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn().mockResolvedValue('file:///tmp/x.png') }));

describe('captureShareImage', () => {
  const ref = { current: {} as never };

  it('passes width and height scaled by the same 3x factor from the laid-out size (aspect ratio kept)', async () => {
    await captureShareImage(ref, { width: 360, height: 523 });
    expect(captureRef).toHaveBeenCalledWith(ref, {
      format: 'png',
      result: 'tmpfile',
      width: 1080,
      height: 1569,
    });
  });

  it('fails when the view is not mounted or has not been laid out yet', async () => {
    await expect(captureShareImage({ current: null }, { width: 360, height: 500 })).rejects.toThrow();
    await expect(captureShareImage(ref, null)).rejects.toThrow();
  });
});
