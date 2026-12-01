import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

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
    const mine = screen.getByRole('radio', { name: 'カスタム(未保存)' });
    expect(mine.props.accessibilityState).toEqual({ selected: true });
    const cell = screen.getByRole('radio', { name: 'その他の色（カスタム）' });
    expect(cell.props.accessibilityState).toEqual({ selected: false });
  });
});

describe('FolderColorPicker 基本の色', () => {
  it('lays out the 10 palette colors in 5 columns; the selected one is a radio with selected state', async () => {
    await render(<FolderColorPicker value="warning" onChange={() => undefined} />);
    const radios = screen.getAllByRole('radio');
    // 10 palette + the + cell (no マイカラー yet)
    expect(radios).toHaveLength(11);
    expect(radios[1]!.props.accessibilityLabel).toBe('オレンジ');
    expect(radios[1]!.props.accessibilityState).toEqual({ selected: true });
    expect(radios[0]!.props.accessibilityState).toEqual({ selected: false });
    expect(screen.getByText('基本の色')).toBeTruthy();
    expect(screen.getAllByText('オレンジ')).toHaveLength(1);
  });
});

describe('FolderColorPicker マイカラー', () => {
  it('lists saved colors as 「マイカラー N」 radios after the palette', async () => {
    const onChange = jest.fn();
    await render(<FolderColorPicker value="#222222" onChange={onChange} myColors={['#111111', '#222222']} />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(13);
    expect(radios[10]!.props.accessibilityLabel).toBe('マイカラー 1');
    expect(radios[11]!.props.accessibilityLabel).toBe('マイカラー 2');
    expect(radios[11]!.props.accessibilityState).toEqual({ selected: true });
    expect(radios[10]!.props.accessibilityState).toEqual({ selected: false });
    await fireEvent.press(radios[10]!);
    expect(onChange).toHaveBeenCalledWith('#111111');
    // saved + selected: no unsaved label, no guide card
    expect(screen.queryByText('未保存')).toBeNull();
    expect(screen.queryByText('マイカラーに保存')).toBeNull();
  });

  it('colors folders use are not added automatically (only saved ones show)', async () => {
    await render(<FolderColorPicker value="primary" onChange={() => undefined} myColors={[]} />);
    expect(screen.queryByLabelText(/マイカラー \d/)).toBeNull();
  });

  it('編集 shows × badges and the note, hides 色を追加 and the unsaved color; × removes at once; 完了 returns', async () => {
    const onRemove = jest.fn();
    await render(
      <FolderColorPicker
        value="#AA2200"
        onChange={() => undefined}
        myColors={['#111111', '#222222']}
        onRemoveMyColor={onRemove}
      />,
    );
    expect(screen.getByText('未保存')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: '編集' }));
    expect(screen.getByRole('button', { name: '完了' })).toBeTruthy();
    expect(screen.getByText(/× でマイカラーから消せます/)).toBeTruthy();
    expect(screen.queryByText('未保存')).toBeNull();
    expect(screen.queryByRole('radio', { name: 'その他の色（カスタム）' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'マイカラー 2を削除' }));
    expect(onRemove).toHaveBeenCalledWith('#222222');
    await fireEvent.press(screen.getByRole('button', { name: '完了' }));
    expect(screen.queryByRole('button', { name: 'マイカラー 1を削除' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'その他の色（カスタム）' })).toBeTruthy();
  });

  it('long press does nothing (the confirmation sheet was replaced by edit mode)', async () => {
    const onRemove = jest.fn();
    await render(
      <FolderColorPicker value="primary" onChange={() => undefined} myColors={['#111111']} onRemoveMyColor={onRemove} />,
    );
    await fireEvent(screen.getByRole('radio', { name: 'マイカラー 1' }), 'longPress');
    expect(onRemove).not.toHaveBeenCalled();
  });
});

describe('FolderColorPicker 未保存の色', () => {
  function Host({ initial = 'primary', saved = ['#111111'], onAdd = jest.fn(), onChangeSpy = jest.fn() }) {
    const [v, setV] = useState<string>(initial);
    const [list, setList] = useState<string[]>(saved);
    return (
      <FolderColorPicker
        value={v as never}
        onChange={(k) => {
          onChangeSpy(k);
          setV(k);
        }}
        myColors={list}
        onAddMyColor={(c) => {
          onAdd(c);
          setList((p) => [c, ...p.filter((x) => x !== c)].slice(0, 12));
        }}
      />
    );
  }

  it('picking shows one unsaved swatch + the guide card; it stays after tapping other colors', async () => {
    const onChangeSpy = jest.fn();
    await render(<Host onChangeSpy={onChangeSpy} />);
    expect(screen.queryByText('この色を次も使う？')).toBeNull();
    for (const hex of ['#AA0000FF', '#AA1100FF', '#AA2200FF']) {
      await act(async () => mockPickerChange.current?.(hex));
    }
    expect(screen.getAllByLabelText('カスタム(未保存)')).toHaveLength(1);
    expect(screen.getByText('未保存')).toBeTruthy();
    expect(screen.getByText('この色を次も使う？')).toBeTruthy();
    expect(screen.getByText('保存しなくても、このフォルダーには使えます')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('マイカラー 1'));
    expect(screen.getByLabelText('カスタム(未保存)').props.accessibilityState).toEqual({ selected: false });
    expect(screen.queryByText('この色を次も使う？')).toBeNull();
    await fireEvent.press(screen.getByLabelText('カスタム(未保存)'));
    expect(onChangeSpy).toHaveBeenLastCalledWith('#AA2200');
    expect(screen.getByText('この色を次も使う？')).toBeTruthy();
  });

  it('a custom color of an edited folder that is not saved shows as unsaved with the card', async () => {
    await render(<Host initial="#ABCDEF" saved={[]} />);
    expect(screen.getByLabelText('カスタム(未保存)').props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText('マイカラーに保存')).toBeTruthy();
  });

  it('マイカラーに保存 saves at the front; card and 未保存 disappear', async () => {
    const onAdd = jest.fn();
    await render(<Host onAdd={onAdd} />);
    await act(async () => mockPickerChange.current?.('#AA2200FF'));
    await fireEvent.press(screen.getByRole('button', { name: 'マイカラーに保存' }));
    expect(onAdd).toHaveBeenCalledWith('#AA2200');
    expect(screen.queryByText('未保存')).toBeNull();
    expect(screen.queryByText('この色を次も使う？')).toBeNull();
    const radios = screen.getAllByRole('radio');
    expect(radios[10]!.props.accessibilityLabel).toBe('マイカラー 1');
    expect(radios[10]!.props.accessibilityState).toEqual({ selected: true });
  });

  it('at the limit the guide text changes and the button hints the replacement', async () => {
    const twelve = Array.from({ length: 12 }, (_, i) => `#0000${(i + 16).toString(16).toUpperCase()}0`);
    await render(<Host initial="#AA2200" saved={twelve} />);
    expect(screen.getByText('いっぱいのため、いちばん古い色と入れ替わります')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'マイカラーに保存' }).props.accessibilityHint).toBe(
      'いちばん古い色と入れ替わります',
    );
  });
});
