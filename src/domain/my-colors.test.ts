import {
  addMyColor,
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

  it('saving colors in a row adds each to the front (newest first)', () => {
    let saved = addMyColor([], '#111111');
    saved = addMyColor(saved, '#222222');
    saved = addMyColor(saved, '#333333');
    expect(saved).toEqual(['#333333', '#222222', '#111111']);
  });

  it('a repeated color (normalized) moves to the front instead of duplicating', () => {
    expect(addMyColor(['#333333', '#222222', '#111111'], '#111')).toEqual(['#111111', '#333333', '#222222']);
  });

  it('ignores an invalid color', () => {
    expect(addMyColor(['#111111'], 'zzz')).toEqual(['#111111']);
  });

  it('over the limit, the oldest color is replaced', () => {
    let saved: string[] = [];
    for (let i = 1; i <= MY_COLOR_LIMIT + 2; i++) saved = addMyColor(saved, hex(i));
    expect(saved).toHaveLength(MY_COLOR_LIMIT);
    expect(saved[0]).toBe(hex(MY_COLOR_LIMIT + 2));
    expect(saved).not.toContain(hex(1));
    expect(saved).not.toContain(hex(2));
  });

  it('removes a color', () => {
    expect(removeMyColor(['#111111', '#222222'], '#222222')).toEqual(['#111111']);
  });
});
