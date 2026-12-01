import {
  addMyColor,
  canRemoveMyColor,
  customColorsOf,
  mergeMyColors,
  MY_COLOR_LIMIT,
  parseMyColors,
  removeMyColor,
  serializeMyColors,
} from './my-colors';

const hex = (i: number) => `#${i.toString(16).padStart(6, '0').toUpperCase()}`;

describe('my colors', () => {
  it('parses stored JSON, normalizing and ignoring junk', () => {
    expect(parseMyColors(undefined)).toEqual([]);
    expect(parseMyColors('not json')).toEqual([]);
    expect(parseMyColors('{"a":1}')).toEqual([]);
    expect(parseMyColors(serializeMyColors(['#abc', '#AABBCC', 'red', '#112233']))).toEqual([
      '#AABBCC',
      '#112233',
    ]);
  });

  it('picking colors in a row adds each to the front (newest first)', () => {
    let picked = addMyColor([], [], '#111111');
    picked = addMyColor(picked, [], '#222222');
    picked = addMyColor(picked, [], '#333333');
    expect(picked).toEqual(['#333333', '#222222', '#111111']);
  });

  it('a repeated color (normalized) moves to the front instead of duplicating', () => {
    const picked = addMyColor(['#333333', '#222222', '#111111'], [], '#111');
    expect(picked).toEqual(['#111111', '#333333', '#222222']);
  });

  it('ignores an invalid color', () => {
    expect(addMyColor(['#111111'], [], 'zzz')).toEqual(['#111111']);
  });

  it('over the limit, the oldest picked color goes first', () => {
    let picked: string[] = [];
    for (let i = 1; i <= MY_COLOR_LIMIT + 2; i++) picked = addMyColor(picked, [], hex(i));
    expect(picked).toHaveLength(MY_COLOR_LIMIT);
    expect(picked[0]).toBe(hex(MY_COLOR_LIMIT + 2));
    expect(picked).not.toContain(hex(1));
    expect(picked).not.toContain(hex(2));
  });

  it('never drops a color a folder uses, skipping to the next oldest', () => {
    const used = [hex(1)];
    let picked: string[] = [];
    for (let i = 1; i <= MY_COLOR_LIMIT; i++) picked = addMyColor(picked, used, hex(i));
    picked = addMyColor(picked, used, hex(99));
    expect(picked).toContain(hex(1));
    expect(picked).not.toContain(hex(2));
    expect(mergeMyColors(picked, used)).toHaveLength(MY_COLOR_LIMIT);
  });

  it('merges picked (a) and folder-used (b) colors without duplicates; (a) comes first', () => {
    expect(mergeMyColors(['#111111', '#222222'], ['#222222', '#333333'])).toEqual([
      '#111111',
      '#222222',
      '#333333',
    ]);
  });

  it('customColorsOf keeps only valid custom colors from folder values', () => {
    expect(customColorsOf(['primary', '#abc', null, undefined, '#AABBCC', '#123456'])).toEqual([
      '#AABBCC',
      '#123456',
    ]);
  });

  it('only colors no folder uses can be removed', () => {
    expect(canRemoveMyColor(['#111111'], '#111111')).toBe(false);
    expect(canRemoveMyColor(['#111111'], '#222222')).toBe(true);
    expect(removeMyColor(['#111111', '#222222'], '#222222')).toEqual(['#111111']);
  });
});
