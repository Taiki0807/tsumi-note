import { ColorPicker, Host } from '@expo/ui/swift-ui';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { Icon } from '@/components/icons';
import {
  CUSTOM_COLOR_LABEL,
  FOLDER_PALETTE,
  fontFamily,
  folderColorLabel,
  folderTone,
  normalizeHexColor,
  radius,
  useTheme,
  useThemeName,
  type FolderColorValue,
} from '@/design';
import { MY_COLOR_LIMIT } from '@/domain/my-colors';

type Props = {
  value: FolderColorValue;
  onChange: (key: FolderColorValue) => void;
  /** マイカラー: colors saved explicitly (`#RRGGBB`, newest first). */
  myColors?: readonly string[];
  /** 「マイカラーに保存」: saves the selected unsaved custom color (replaces the oldest at the limit). */
  onAddMyColor?: (color: string) => void;
  /** × in edit mode: removes without confirmation. Folder colors are not affected. */
  onRemoveMyColor?: (color: string) => void;
};

const FALLBACK_PICKER_COLOR = '#7C5CFC';
/** Design 12: 44pt color circles; the selected one gets a check, a 3pt gap and a 2.5pt ring in its own color. */
const CELL = 44;
const DOT = 44;
const PER_ROW = 5;
const RING_GAP = 3;
const RING_WIDTH = 2.5;
/**
 * How far the selection ring reaches outside a circle. The sheet's ScrollView clips to its bounds, so the rows keep
 * at least this much side padding (design: 3) or an edge column's ring gets cut off.
 */
const RING_OUTSET = RING_GAP + RING_WIDTH;
const BADGE = 22;
/** The edit-mode × badge sits this far outside the circle's top-right corner. */
const BADGE_OUTSET = 6;
/** Footer slot (guide card / edit note) height, so the sheet does not jump when the card comes and goes. */
const FOOTER_MIN_HEIGHT = 70;

/**
 * Figma 12 (node 197:515) › 色 › 「その他の色」 (adapted to 44pt): circle filled with an ANGULAR gradient (start = 3 o'clock,
 * clockwise) > 26pt center hole in the surface color. Stop positions are the Figma values.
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
 * Folder color choice (folder create / edit sheet), design 12 / 12b / 12c › 色: heading + selected name, 「基本の色」
 * (5 columns), 「マイカラー」 (saved colors, an unsaved one, 「色を追加」), a save guide card and an edit mode with ×.
 */
export function FolderColorPicker({ value, onChange, myColors = [], onAddMyColor, onRemoveMyColor }: Props) {
  const colors = useTheme();
  const isDark = useThemeName() === 'dark';
  const [editing, setEditing] = useState(false);
  // The last color chosen with the system picker, kept (unsaved) until the sheet closes so other colors can be tried.
  const [provisional, setProvisional] = useState<string | null>(null);
  const selectedCustom = normalizeHexColor(value);
  const ios = Platform.OS === 'ios';
  // A custom color that is not saved yet (picked now, or the one an edited folder already has).
  const unsavedColor =
    provisional && !myColors.includes(provisional)
      ? provisional
      : selectedCustom && !myColors.includes(selectedCustom)
        ? selectedCustom
        : null;
  const canSave = ios && !editing && selectedCustom !== null && !myColors.includes(selectedCustom);
  const full = myColors.length >= MY_COLOR_LIMIT;
  const selectedTone = folderTone(value, colors, isDark);
  const caption = {
    fontFamily: fontFamily.extraBold,
    fontSize: 12,
    lineHeight: 16,
    color: colors.textSecondary,
  };

  const baseRows: (typeof FOLDER_PALETTE)[number][][] = [];
  for (let i = 0; i < FOLDER_PALETTE.length; i += PER_ROW)
    baseRows.push(FOLDER_PALETTE.slice(i, i + PER_ROW));

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text
          style={{
            fontFamily: fontFamily.extraBold,
            fontSize: 14,
            lineHeight: 20,
            color: colors.textPrimary,
          }}
        >
          色
        </Text>
        <Text
          style={{ fontFamily: fontFamily.extraBold, fontSize: 13, lineHeight: 18, color: selectedTone.icon }}
        >
          {folderColorLabel(value)}
        </Text>
      </View>

      <Text style={caption}>基本の色</Text>
      <View accessibilityRole="radiogroup" style={{ gap: 12, paddingHorizontal: RING_OUTSET }}>
        {baseRows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {row.map((entry) => (
              <Pressable
                key={entry.key}
                accessibilityRole="radio"
                accessibilityLabel={entry.label}
                accessibilityState={{ selected: entry.key === value }}
                onPress={() => onChange(entry.key)}
              >
                <Swatch color={folderTone(entry.key, colors, isDark).icon} selected={entry.key === value} />
              </Pressable>
            ))}
          </View>
        ))}
      </View>

      {ios && (
        <>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 6,
            }}
          >
            <Text style={caption}>マイカラー</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={editing ? '完了' : '編集'}
              hitSlop={12}
              onPress={() => setEditing((e) => !e)}
            >
              <Text
                style={{
                  fontFamily: fontFamily.extraBold,
                  fontSize: 13,
                  lineHeight: 18,
                  color: colors.primary,
                }}
              >
                {editing ? '完了' : '編集'}
              </Text>
            </Pressable>
          </View>
          <View
            accessibilityRole="radiogroup"
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 14,
              paddingHorizontal: Math.max(RING_OUTSET, BADGE_OUTSET),
            }}
          >
            {myColors.map((color, i) => (
              <View key={color}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={`マイカラー ${i + 1}`}
                  accessibilityState={{ selected: color === selectedCustom }}
                  onPress={() => onChange(color as FolderColorValue)}
                >
                  <Swatch
                    color={folderTone(color as FolderColorValue, colors, isDark).icon}
                    selected={color === selectedCustom}
                  />
                </Pressable>
                {editing && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`マイカラー ${i + 1}を削除`}
                    hitSlop={11}
                    onPress={() => onRemoveMyColor?.(color)}
                    style={{ position: 'absolute', top: -BADGE_OUTSET, right: -BADGE_OUTSET }}
                  >
                    <RemoveBadge />
                  </Pressable>
                )}
              </View>
            ))}
            {!editing && unsavedColor && (
              <View style={{ marginBottom: 16 }}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel="カスタム(未保存)"
                  accessibilityState={{ selected: unsavedColor === selectedCustom }}
                  onPress={() => onChange(unsavedColor as FolderColorValue)}
                >
                  <Swatch
                    color={folderTone(unsavedColor as FolderColorValue, colors, isDark).icon}
                    selected={unsavedColor === selectedCustom}
                  />
                </Pressable>
                <Text
                  numberOfLines={1}
                  style={{
                    position: 'absolute',
                    top: CELL + 2,
                    left: -10,
                    width: CELL + 20,
                    textAlign: 'center',
                    fontFamily: fontFamily.extraBold,
                    fontSize: 10,
                    lineHeight: 14,
                    color: colors.textSecondary,
                  }}
                >
                  未保存
                </Text>
              </View>
            )}
            {!editing && (
              <CustomColorCell
                value={value}
                onChange={(hex) => {
                  setProvisional(hex);
                  onChange(hex);
                }}
              />
            )}
          </View>
          <View style={{ minHeight: FOOTER_MIN_HEIGHT, marginTop: 2 }}>
            {editing ? (
              <Text
                style={{
                  fontFamily: fontFamily.bold,
                  fontSize: 12,
                  lineHeight: 18,
                  color: colors.textSecondary,
                  marginTop: 2,
                }}
              >
                × でマイカラーから消せます。この色を使っているフォルダーの色は変わりません。
              </Text>
            ) : (
              canSave &&
              selectedCustom && (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    backgroundColor: colors.surfaceMuted,
                    borderRadius: radius.md,
                    paddingTop: 10,
                    paddingRight: 10,
                    paddingBottom: 10,
                    paddingLeft: 14,
                    marginTop: 12,
                  }}
                >
                  <View
                    style={{
                      width: 22,
                      height: 22,
                      borderRadius: 11,
                      backgroundColor: folderTone(selectedCustom as FolderColorValue, colors, isDark).icon,
                    }}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontFamily: fontFamily.extraBold,
                        fontSize: 13,
                        lineHeight: 18,
                        color: colors.textPrimary,
                      }}
                    >
                      この色を次も使う？
                    </Text>
                    <Text
                      style={{
                        fontFamily: fontFamily.bold,
                        fontSize: 11,
                        lineHeight: 16,
                        color: colors.textSecondary,
                      }}
                    >
                      {full
                        ? 'いっぱいのため、いちばん古い色と入れ替わります'
                        : '保存しなくても、このフォルダーには使えます'}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="マイカラーに保存"
                    accessibilityHint={full ? 'いちばん古い色と入れ替わります' : undefined}
                    hitSlop={4}
                    onPress={() => {
                      onAddMyColor?.(selectedCustom);
                      setProvisional(null);
                    }}
                    style={{
                      height: 36,
                      paddingHorizontal: 14,
                      borderRadius: radius.full,
                      backgroundColor: colors.primary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Text
                      numberOfLines={1}
                      style={{
                        fontFamily: fontFamily.extraBold,
                        fontSize: 13,
                        lineHeight: 18,
                        color: colors.textOnPrimary,
                      }}
                    >
                      マイカラーに保存
                    </Text>
                  </Pressable>
                </View>
              )
            )}
          </View>
        </>
      )}
    </View>
  );
}

/** 44pt color circle. Selected: white check, then a 3pt gap and a 2.5pt ring in the same color. */
function Swatch({ color, selected }: { color: string; selected: boolean }) {
  return (
    <View style={{ width: CELL, height: CELL, alignItems: 'center', justifyContent: 'center' }}>
      {selected && (
        <View
          style={{
            position: 'absolute',
            top: -RING_OUTSET,
            left: -RING_OUTSET,
            width: CELL + 2 * RING_OUTSET,
            height: CELL + 2 * RING_OUTSET,
            borderRadius: (CELL + 2 * RING_OUTSET) / 2,
            borderWidth: RING_WIDTH,
            borderColor: color,
          }}
        />
      )}
      <View
        style={{
          width: DOT,
          height: DOT,
          borderRadius: DOT / 2,
          backgroundColor: color,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected && <Icon name="check" size={20} color="#FFFFFF" strokeWidth={2.6} />}
      </View>
    </View>
  );
}

/** 22pt delete badge: ink circle, 2pt surface border, white × (10pt, stroke 2, round caps). */
function RemoveBadge() {
  const colors = useTheme();
  return (
    <View
      style={{
        width: BADGE,
        height: BADGE,
        borderRadius: BADGE / 2,
        backgroundColor: colors.textPrimary,
        borderWidth: 2,
        borderColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={10} height={10} viewBox="0 0 10 10">
        <Path d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" />
      </Svg>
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
