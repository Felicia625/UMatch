import { shouldOfferDownload } from '../../src/utils/desktopApp';

describe('shouldOfferDownload', () => {
  test('is offered on the website in a normal browser', () => {
    expect(shouldOfferDownload('web', false)).toBe(true);
  });

  test('is not offered inside the Windows app (Electron)', () => {
    expect(shouldOfferDownload('web', true)).toBe(false);
  });

  test('is not offered in the Android or iOS app', () => {
    expect(shouldOfferDownload('android', false)).toBe(false);
    expect(shouldOfferDownload('ios', false)).toBe(false);
  });
});
