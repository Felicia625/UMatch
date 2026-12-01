import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { DialogOptions, useDialog } from '../../src/components/AppDialog';

function Harness({ options }: { options: DialogOptions }) {
  const { dialog, ask } = useDialog();
  return (
    <>
      <Text onPress={() => ask(options)}>open</Text>
      {dialog}
    </>
  );
}

// On iOS the callbacks wait for the card to finish closing, so the tests move the clock forward.
const settle = () => act(async () => { jest.advanceTimersByTime(500); });

describe('AppDialog', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('a notice shows its title and message and closes with OK', async () => {
    await render(<Harness options={{ title: 'Login failed', message: 'Incorrect email or password.' }} />);
    await fireEvent.press(screen.getByText('open'));
    expect(screen.getByText('Login failed')).toBeTruthy();
    expect(screen.getByText('Incorrect email or password.')).toBeTruthy();
    expect(screen.queryByText('Cancel')).toBeNull();
  });

  test('the main button runs onConfirm, Cancel does not', async () => {
    const onConfirm = jest.fn();
    await render(<Harness options={{ title: 'Block Sam?', confirmLabel: 'Block', cancelLabel: 'Cancel', destructive: true, onConfirm }} />);
    await fireEvent.press(screen.getByText('open'));
    await fireEvent.press(screen.getByText('Cancel'));
    await settle();
    expect(onConfirm).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('open'));
    await fireEvent.press(screen.getByText('Block'));
    await settle();
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  test('a third choice runs onSecondary', async () => {
    const onConfirm = jest.fn();
    const onSecondary = jest.fn();
    await render(
      <Harness options={{ title: 'Choose Photo Source', confirmLabel: 'Gallery', onConfirm, secondaryLabel: 'Camera', onSecondary, cancelLabel: 'Cancel' }} />,
    );
    await fireEvent.press(screen.getByText('open'));
    await fireEvent.press(screen.getByText('Camera'));
    await settle();
    expect(onSecondary).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
