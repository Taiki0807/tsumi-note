import { fireEvent, render, screen } from '@testing-library/react-native';

import { AddSessionScreen } from './add-session-screen';

const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
const mockRemove = jest.fn(() => true);
const mockSession = {
  id: 's1',
  folderId: null,
  startedAt: new Date(2026, 9, 28, 9, 0).getTime(),
  endedAt: new Date(2026, 9, 28, 10, 0).getTime(),
  durationSeconds: 3600,
};

jest.mock('expo-router', () => ({
  router: { back: () => mockBack() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock('./use-day-record', () => ({
  useAddSession: () => ({ folders: [], add: jest.fn() }),
  useEditSession: () => ({ folders: [], session: mockSession, save: jest.fn(), remove: () => mockRemove() }),
}));
jest.mock('./folder-colors', () => ({ useFolderColors: () => () => '#000000' }));
jest.mock('@/features/timer/folder-picker-sheet', () => ({ FolderPickerSheet: () => null }));
// reanimated を使う実UI部品は jest では読み込めないため、確認シートを含め単純な代替に置き換える
jest.mock('@/components/form-ui', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text, View } = require('react-native');
  const Button = ({ label, onPress }: { label: string; onPress: () => void }) => (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text>{label}</Text>
    </Pressable>
  );
  return {
    BottomSheet: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
      visible ? <View>{children}</View> : null,
    Button,
    ConfirmDeleteSheet: ({
      visible,
      title,
      onCancel,
      onConfirm,
    }: {
      visible: boolean;
      title: string;
      onCancel: () => void;
      onConfirm: () => void;
    }) =>
      visible ? (
        <View>
          <Text>{title}</Text>
          <Button label="キャンセル" onPress={onCancel} />
          <Button label="削除する" onPress={onConfirm} />
        </View>
      ) : null,
  };
});
jest.mock('@/features/settings/settings-ui', () => ({
  SettingsScaffold: ({ children }: { children: React.ReactNode }) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { View } = require('react-native');
    return <View>{children}</View>;
  },
}));

describe('記録の削除ボタン', () => {
  beforeEach(() => jest.clearAllMocks());

  it('新規の手入力では表示しない', async () => {
    mockParams = {};
    await render(<AddSessionScreen />);
    expect(screen.queryByText('この記録を削除')).toBeNull();
  });

  it('編集時は表示され、キャンセルでは削除されない', async () => {
    mockParams = { sessionId: 's1' };
    await render(<AddSessionScreen />);
    await fireEvent.press(screen.getByText('この記録を削除'));
    expect(screen.getByText('この記録を削除しますか？')).toBeTruthy();
    await fireEvent.press(screen.getByText('キャンセル'));
    expect(mockRemove).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('確認で削除すると削除して前の画面へ戻る', async () => {
    mockParams = { sessionId: 's1' };
    await render(<AddSessionScreen />);
    await fireEvent.press(screen.getByText('この記録を削除'));
    await fireEvent.press(screen.getByText('削除する'));
    expect(mockRemove).toHaveBeenCalledTimes(1);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });
});
