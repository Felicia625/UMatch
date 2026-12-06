import { fireEvent, render, screen } from '@testing-library/react-native';
import { GetAppLink } from '../../src/components/GetAppLink';

const mockPush = jest.fn();
let mockOffer = true;
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
// canOfferDownload depends on the platform (web only), so the test switches it on and off directly.
jest.mock('../../src/utils/desktopApp', () => ({
  get canOfferDownload() {
    return mockOffer;
  },
}));

describe('GetAppLink', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockOffer = true;
  });

  test('opens the Download page when pressed', async () => {
    await render(<GetAppLink />);
    await fireEvent.press(screen.getByText('Get app'));
    expect(mockPush).toHaveBeenCalledWith('/download');
  });

  test('is reachable by its accessibility label', async () => {
    await render(<GetAppLink />);
    expect(screen.getByLabelText('Get the UMatch app')).toBeTruthy();
  });

  test('renders nothing where the app downloads are not offered (Android app, Windows app)', async () => {
    mockOffer = false;
    await render(<GetAppLink />);
    expect(screen.queryByText('Get app')).toBeNull();
  });
});
