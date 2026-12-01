import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Alert } from 'react-native';

import {
  FolderColorPicker,
  HOLE,
  PLUS_SIZE,
  PLUS_STROKE,
  RAINBOW_STOPS,
  rainbowColorAt,
} from './folder-color-picker';

const mockPickerChange: { current?: (hex: string) => void } = {};

jest.mock('@expo/ui/swift-ui', () => {
  const { View } = jest.requireActual('react-native');
  const ColorPicker = (props: { onSelectionChange?: (hex: string) => void }) => {
    mockPickerChange.current = props.onSelectionChange;
    return <View />;
  };
  return { Host: View, ColorPicker };
});

// reanimated を使う実の確認シートは jest では読み込めないため、単純な代替に置き換える
jest.mock('@/components/form-ui', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text, View } = require('react-native');
  const Button = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text>{label}</Text>
    </Pressable>
  );
  return {
    ConfirmDeleteSheet: ({
      visible,
      confirmLabel = '削除する',
      onCancel,
      onConfirm,
    }: {
      visible: boolean;
      confirmLabel?: string;
      onCancel: () => void;
      onConfirm: () => void;
    }) =>
      visible ? (
        <View>
          <Button label="キャンセル" onPress={onCancel} />
          <Button label={confirmLabel} onPress={onConfirm} />
        </View>
      ) : null,
  };
});

jest.mock('react-native', () => {
  const rn = jest.requireActual('react-native');
  rn.Platform.OS = 'ios';
  return rn;
});

describe('FolderColorPicker 「その他の色」', () => {
  it('uses the Figma 197:515 gradient stops and hole size', () => {
    expect(RAINBOW_STOPS.map((s) => [s.position, s.color])).toEqual([
      [0, '#FF4D4D'],
      [0.2, '#FFC400'],
      [0.4, '#3DDC84'],
      [0.6, '#1A96F0'],
      [0.8, '#B44DFF'],
      [1, '#FF4D4D'],
    ]);
    expect(HOLE).toBe(26);
    expect(rainbowColorAt(0.2)).toBe('#ffc400');
    expect(rainbowColorAt(0)).toBe(rainbowColorAt(1));
  });

  it('unselected: shows the rainbow circle, not selected', async () => {
    await render(<FolderColorPicker value="primary" onChange={() => undefined} />);
    expect(screen.getByTestId('rainbow-circle')).toBeTruthy();
    expect(screen.getByTestId('rainbow-plus')).toBeTruthy();
    expect([PLUS_SIZE, PLUS_STROKE]).toEqual([16, 1.6]);
    const cell = screen.getByRole('radio', { name: 'その他の色（カスタム）' });
    expect(cell.props.accessibilityState).toEqual({ selected: false });
    expect(cell.props.accessibilityHint).toBe('タップするとカラーピッカーが開きます');
  });

  it('selected custom color: shown as a マイカラー swatch (selected); the + cell stays unselected', async () => {
    await render(<FolderColorPicker value="#112233" onChange={() => undefined} />);
    expect(screen.getByTestId('rainbow-circle')).toBeTruthy();
    const mine = screen.getByRole('radio', { name: 'カスタムカラー #112233' });
    expect(mine.props.accessibilityState).toEqual({ selected: true });
    const cell = screen.getByRole('radio', { name: 'その他の色（カスタム）' });
    expect(cell.props.accessibilityState).toEqual({ selected: false });
  });
});

describe('FolderColorPicker マイカラー', () => {
  const noop = () => undefined;

  it('lists every my color after the palette, with radio role, label, selection and hint', async () => {
    const onChange = jest.fn();
    await render(<FolderColorPicker value="#222222" onChange={onChange} myColors={['#111111', '#222222']} />);
    const radios = screen.getAllByRole('radio');
    // 10 palette + 2 my colors + the + cell
    expect(radios).toHaveLength(13);
    expect(radios[10]!.props.accessibilityLabel).toBe('カスタムカラー #111111');
    expect(radios[12]!.props.accessibilityLabel).toBe('その他の色（カスタム）');
    expect(radios[10]!.props.accessibilityState).toEqual({ selected: false });
    expect(radios[10]!.props.accessibilityHint).toBe('長押しでマイカラーから外せます');
    expect(radios[11]!.props.accessibilityState).toEqual({ selected: true });
    await fireEvent.press(radios[10]!);
    expect(onChange).toHaveBeenCalledWith('#111111');
  });

  it('long press asks for confirmation, then removes the color', async () => {
    const onRemove = jest.fn();
    await render(
      <FolderColorPicker value="primary" onChange={noop} myColors={['#111111']} onRemoveMyColor={onRemove} />,
    );
    await fireEvent(screen.getByRole('radio', { name: 'カスタムカラー #111111' }), 'longPress');
    expect(onRemove).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByText('外す'));
    expect(onRemove).toHaveBeenCalledWith('#111111');
  });

  it('cancelling the confirmation keeps the color', async () => {
    const onRemove = jest.fn();
    await render(
      <FolderColorPicker value="primary" onChange={noop} myColors={['#111111']} onRemoveMyColor={onRemove} />,
    );
    await fireEvent(screen.getByRole('radio', { name: 'カスタムカラー #111111' }), 'longPress');
    await fireEvent.press(await screen.findByText('キャンセル'));
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('colors used by folders (or selected) cannot be removed: an alert, no confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onRemove = jest.fn();
    await render(
      <FolderColorPicker
        value="primary"
        onChange={noop}
        myColors={['#111111']}
        lockedColors={['#111111']}
        onRemoveMyColor={onRemove}
      />,
    );
    const cell = screen.getByRole('radio', { name: 'カスタムカラー #111111' });
    expect(cell.props.accessibilityHint).toBe('使用中のため外せません');
    await fireEvent(cell, 'longPress');
    expect(alert).toHaveBeenCalled();
    expect(screen.queryByText('外す')).toBeNull();
    expect(onRemove).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

describe('FolderColorPicker 仮のスウォッチ', () => {
  it('shows one provisional swatch first among my colors while dragging, and never saves', async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <FolderColorPicker value="primary" onChange={onChange} myColors={['#111111']} />,
    );
    for (const hex of ['#AA0000FF', '#AA1100FF', '#AA2200FF']) {
      await act(async () => mockPickerChange.current?.(hex));
    }
    // The picker reports each value through onChange only (no persistence callback exists).
    expect(onChange).toHaveBeenCalledTimes(3);
    expect(onChange).toHaveBeenLastCalledWith('#AA2200');
    await rerender(<FolderColorPicker value="#AA2200" onChange={onChange} myColors={['#111111']} />);
    const radios = screen.getAllByRole('radio');
    // 10 palette + provisional + #111111 + the + cell
    expect(radios).toHaveLength(13);
    expect(radios[10]!.props.accessibilityLabel).toBe('カスタムカラー #AA2200');
    expect(radios[10]!.props.accessibilityState).toEqual({ selected: true });
    expect(radios[11]!.props.accessibilityLabel).toBe('カスタムカラー #111111');
  });

  it('long-pressing the provisional swatch does not open the remove sheet', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onRemove = jest.fn();
    await render(<FolderColorPicker value="#AA2200" onChange={() => undefined} onRemoveMyColor={onRemove} />);
    await fireEvent(screen.getByLabelText('カスタムカラー #AA2200'), 'longPress');
    expect(alert).toHaveBeenCalled();
    expect(onRemove).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});
