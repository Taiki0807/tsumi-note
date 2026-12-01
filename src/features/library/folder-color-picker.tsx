import { ColorPicker, Host } from '@expo/ui/swift-ui';
import { useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Button, ConfirmDeleteSheet } from '@/components/form-ui';
import { Icon } from '@/components/icons';
import {
  CUSTOM_COLOR_LABEL,
  FOLDER_PALETTE,
  fontFamily,
  folderTone,
  normalizeHexColor,
  typography,
  useTheme,
  useThemeName,
  type FolderColorValue,
} from '@/design';
import { MY_COLOR_LIMIT } from '@/domain/my-colors';

type Props = {
  value: FolderColorValue;
  onChange: (key: FolderColorValue) => void;
  /** マイカラー (`#RRGGBB`, newest first). The selected custom color is always shown first as a provisional swatch (not saved) even if missing here. */
  myColors?: readonly string[];
  /** マイカラー that live folders use: they cannot be removed. */
  lockedColors?: readonly string[];
  /** 「マイカラーに追加」: saves the selected unsaved custom color (replaces the oldest unused one at the limit). */
  onAddMyColor?: (color: string) => void;
  onRemoveMyColor?: (color: string) => void;
};

const FALLBACK_PICKER_COLOR = '#7C5CFC';
/** Figma 12 › Swatch: 50pt cell, 40pt color circle; the selected cell gets a 2.5pt ring in its own color. */
const CELL = 50;
const DOT = 40;
const PER_ROW = 5;
/**
 * Figma 12 (node 197:515) › 色 › 「その他の色」: 50pt cell (no ring while unselected) > 40pt circle filled with an
 * ANGULAR gradient (start = 3 o'clock, clockwise; handles (0.5,0.5) (1,0.5) (0.5,1)) > 26pt center hole in the
 * surface color (variable 190:42). Stop positions are the Figma values.
 */
export const RAINBOW_STOPS: readonly { position: number; color: string }[] = [
  { position: 0, color: '#FF4D4D' },
  { position: 0.2, color: '#FFC400' },
  { position: 0.4, color: '#3DDC84' },
  { position: 0.6, color: '#1A96F0' },
  { position: 0.8, color: '#B44DFF' },
  { position: 1, color: '#FF4D4D' },
];
export const HOLE = 26;
/** Figma 423:1229 Icon/plus: 16pt box, 1.6pt stroke, centered in the 50pt cell (offset 0). Shown only while unselected. */
export const PLUS_SIZE = 16;
export const PLUS_STROKE = 1.6;
const RAINBOW_SEGMENTS = 120;

function lerpHex(a: string, b: string, t: number): string {
  const ch = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Color of the angular gradient at `position` (0..1) by linear interpolation between the Figma stops. */
export function rainbowColorAt(position: number): string {
  const p = Math.min(1, Math.max(0, position));
  for (let i = 1; i < RAINBOW_STOPS.length; i++) {
    const [prev, next] = [RAINBOW_STOPS[i - 1]!, RAINBOW_STOPS[i]!];
    if (p <= next.position)
      return lerpHex(prev.color, next.color, (p - prev.position) / (next.position - prev.position));
  }
  return RAINBOW_STOPS[RAINBOW_STOPS.length - 1]!.color;
}

/** Thin pie slices (clockwise from 3 o'clock) approximating the angular gradient with react-native-svg. */
function RainbowCircle({ holeColor }: { holeColor: string }) {
  const r = DOT / 2;
  const slices = Array.from({ length: RAINBOW_SEGMENTS }, (_, i) => {
    const a0 = (i / RAINBOW_SEGMENTS) * 2 * Math.PI;
    // Overlap each slice slightly into the next one so no seam shows.
    const a1 = ((i + 1.5) / RAINBOW_SEGMENTS) * 2 * Math.PI;
    const point = (a: number) => `${(r + r * Math.cos(a)).toFixed(3)} ${(r + r * Math.sin(a)).toFixed(3)}`;
    return (
      <Path
        key={i}
        d={`M${r} ${r} L${point(a0)} A${r} ${r} 0 0 1 ${point(a1)} Z`}
        fill={rainbowColorAt((i + 0.5) / RAINBOW_SEGMENTS)}
      />
    );
  });
  return (
    <Svg width={DOT} height={DOT} viewBox={`0 0 ${DOT} ${DOT}`} testID="rainbow-circle">
      {slices}
      <Circle cx={r} cy={r} r={HOLE / 2} fill={holeColor} />
    </Svg>
  );
}

/**
 * Folder color choice (folder create / edit sheet), Figma 12 › 色: label 「色」, two rows of five 50pt
 * swatches spread across the width (12pt between rows). The selection is the colored ring; each swatch
 * keeps its name as the accessibility label (the name is also shown in the sheet's preview).
 */
export function FolderColorPicker({
  value,
  onChange,
  myColors = [],
  lockedColors = [],
  onAddMyColor,
  onRemoveMyColor,
}: Props) {
  const colors = useTheme();
  const isDark = useThemeName() === 'dark';
  const [removing, setRemoving] = useState<string | null>(null);
  // The last color chosen with the system picker, kept (unsaved) until the sheet closes so other colors can be tried.
  const [provisional, setProvisional] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const selectedCustom = normalizeHexColor(value);
  const ios = Platform.OS === 'ios';
  // マイカラー are shown where the system picker is (iOS), like the 「その他の色」 cell itself.
  const unsavedColor =
    provisional && !myColors.includes(provisional)
      ? provisional
      : selectedCustom && !myColors.includes(selectedCustom)
        ? selectedCustom
        : null;
  const mine = !ios ? [] : unsavedColor ? [unsavedColor, ...myColors] : [...myColors];
  // Button state: shown only for an unsaved custom color that is selected.
  const canAdd = ios && selectedCustom !== null && !myColors.includes(selectedCustom);
  const full = myColors.length >= MY_COLOR_LIMIT;
  const replaceable = myColors.some((c) => !lockedColors.includes(c));
  const addDisabled = full && !replaceable;
  type Cell =
    | { kind: 'palette'; entry: (typeof FOLDER_PALETTE)[number] }
    | { kind: 'mine'; color: string }
    | { kind: 'custom' };
  const cells: Cell[] = [
    ...FOLDER_PALETTE.map((entry): Cell => ({ kind: 'palette', entry })),
    ...mine.map((color): Cell => ({ kind: 'mine', color })),
  ];
  if (ios) cells.push({ kind: 'custom' });
  const rows: Cell[][] = [];
  for (let i = 0; i < cells.length; i += PER_ROW) rows.push(cells.slice(i, i + PER_ROW));

  const longPressMine = (color: string) => {
    if (lockedColors.includes(color) || color === selectedCustom || color === unsavedColor) {
      Alert.alert('この色は外せません', '選択中、またはフォルダーで使われている色です。');
      return;
    }
    setRemoving(color);
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontFamily: fontFamily.extraBold, ...typography.label, color: colors.textPrimary }}>
        色
      </Text>
      <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {row.map((cell) => {
              if (cell.kind === 'custom') {
                return (
                  <CustomColorCell
                    key="custom"
                    value={value}
                    onChange={(hex) => {
                      setProvisional(hex);
                      setAdded(null);
                      onChange(hex);
                    }}
                  />
                );
              }
              if (cell.kind === 'mine') {
                const unsaved = cell.color === unsavedColor;
                const removable =
                  !lockedColors.includes(cell.color) && cell.color !== selectedCustom && !unsaved;
                return (
                  <Pressable
                    key={cell.color}
                    accessibilityRole="radio"
                    accessibilityLabel={`カスタムカラー ${cell.color}`}
                    accessibilityHint={
                      unsaved
                        ? '未保存の色です。「マイカラーに追加」で保存できます'
                        : removable
                          ? '長押しでマイカラーから外せます'
                          : '使用中のため外せません'
                    }
                    accessibilityState={{ selected: cell.color === selectedCustom }}
                    onPress={() => onChange(cell.color as FolderColorValue)}
                    onLongPress={() => longPressMine(cell.color)}
                  >
                    <Swatch
                      color={folderTone(cell.color as FolderColorValue, colors, isDark).icon}
                      selected={cell.color === selectedCustom}
                    />
                  </Pressable>
                );
              }
              const entry = cell.entry;
              return (
                <Pressable
                  key={entry.key}
                  accessibilityRole="radio"
                  accessibilityLabel={entry.label}
                  accessibilityState={{ selected: entry.key === value }}
                  onPress={() => onChange(entry.key)}
                >
                  <Swatch color={folderTone(entry.key, colors, isDark).icon} selected={entry.key === value} />
                </Pressable>
              );
            })}
            {/* Keeps a short last row aligned to the grid. */}
            {Array.from({ length: PER_ROW - row.length }, (_, i) => (
              <View key={`pad${i}`} style={{ width: CELL, height: CELL }} />
            ))}
          </View>
        ))}
      </View>
      {ios && (
        // Fixed height so showing / hiding the button does not make the sheet jump.
        <View style={{ minHeight: 58, gap: 4, alignItems: 'flex-start' }}>
          {canAdd && selectedCustom ? (
            <>
              <Button
                size="sm"
                variant="secondary"
                label="マイカラーに追加"
                hint={full && replaceable ? 'いちばん古い色と入れ替わります' : undefined}
                disabled={addDisabled}
                onPress={() => {
                  onAddMyColor?.(selectedCustom);
                  setProvisional(null);
                  setAdded(selectedCustom);
                }}
              />
              {(full || addDisabled) && (
                <Text
                  style={{
                    fontFamily: fontFamily.regular,
                    ...typography.caption,
                    color: colors.textSecondary,
                  }}
                >
                  {addDisabled
                    ? '使用中の色だけなので、入れ替えられる色がありません'
                    : 'いちばん古い色と入れ替わります'}
                </Text>
              )}
            </>
          ) : (
            selectedCustom !== null &&
            added === selectedCustom && (
              <Text
                accessibilityLiveRegion="polite"
                style={{ fontFamily: fontFamily.bold, ...typography.caption, color: colors.textSecondary }}
              >
                マイカラーに追加しました
              </Text>
            )
          )}
        </View>
      )}
      <ConfirmDeleteSheet
        visible={removing !== null}
        title="マイカラーから外しますか？"
        message={`${removing ?? ''} を一覧から外します。この色を使っているフォルダーはありません。`}
        confirmLabel="外す"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) onRemoveMyColor?.(removing);
          setRemoving(null);
        }}
      />
    </View>
  );
}

function Swatch({ color, selected }: { color: string; selected: boolean }) {
  return (
    <View
      style={{
        width: CELL,
        height: CELL,
        borderRadius: CELL / 2,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: selected ? 2.5 : 0,
        borderColor: color,
      }}
    >
      <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: color }} />
    </View>
  );
}

/**
 * 「その他の色」: drawn in React Native; the iOS standard `ColorPicker` (SwiftUI, no opacity) sits
 * invisibly on top and receives the tap that opens the system picker. A chosen color becomes a マイカラー swatch
 * (it is the selected one), so this cell always stays the rainbow + button and is never selected itself.
 */
function CustomColorCell({ value, onChange }: Props) {
  const colors = useTheme();
  const isDark = useThemeName() === 'dark';
  const custom = normalizeHexColor(value);
  const tone = folderTone(value, colors, isDark);
  return (
    <View
      accessible
      accessibilityRole="radio"
      accessibilityLabel={`その他の色（${CUSTOM_COLOR_LABEL}）`}
      accessibilityHint="タップするとカラーピッカーが開きます"
      accessibilityState={{ selected: false }}
      style={{ width: CELL, height: CELL }}
    >
      <View style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' }}>
        <RainbowCircle holeColor={colors.surface} />
        {/* Figma 423:1229 Icon/plus: 16pt box centered in the cell, 1.6pt round stroke (= 2.4 in the 24 viewBox), variable 190:46 (textPrimary). */}
        <View style={{ position: 'absolute' }} testID="rainbow-plus">
          <Icon
            name="plus"
            size={PLUS_SIZE}
            color={colors.textPrimary}
            strokeWidth={PLUS_STROKE * (24 / PLUS_SIZE)}
          />
        </View>
      </View>
      <View style={{ position: 'absolute', width: CELL, height: CELL, opacity: 0.02 }}>
        <Host style={{ width: CELL, height: CELL }}>
          <ColorPicker
            selection={custom ?? normalizeHexColor(tone.icon) ?? FALLBACK_PICKER_COLOR}
            supportsOpacity={false}
            onSelectionChange={(hex) => {
              const next = normalizeHexColor(hex.slice(0, 7));
              if (next) onChange(next);
            }}
          />
        </Host>
      </View>
    </View>
  );
}
