import { describe, expect, it } from 'vitest';
import { circled, parseNum, wareki, yen, yenMark } from './format';

describe('format', () => {
  it('和暦', () => {
    expect(wareki('2025-12-18')).toBe('令和7年12月18日');
    expect(wareki('2019-05-01')).toBe('令和元年5月1日');
    expect(wareki('2019-04-30')).toBe('平成31年4月30日');
  });
  it('金額', () => {
    expect(yen(-200630)).toBe('-200,630');
    expect(yenMark(1300500)).toBe('¥1,300,500-');
  });
  it('全角数字', () => {
    expect(parseNum('１，２３４．５')).toBe(1234.5);
    expect(parseNum('')).toBeNull();
  });
  it('丸数字', () => {
    expect(circled(1)).toBe('①');
    expect(circled(18)).toBe('⑱');
    expect(circled(21)).toBe('㉑');
  });
});
