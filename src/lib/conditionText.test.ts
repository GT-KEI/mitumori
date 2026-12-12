import { describe, expect, it } from 'vitest';
import { parseConditionText } from './conditionText';

describe('parseConditionText', () => {
  it('1行＝1件、空行は飛ばす（改行コードは CRLF/LF/CR どれでも）', () => {
    expect(parseConditionText('残土処分は別途\r\n\r\n水道・電気は支給\n  \n夜間作業は別途\r')).toEqual([
      '残土処分は別途',
      '水道・電気は支給',
      '夜間作業は別途',
    ]);
  });
  it('行頭の番号は外す（①、1. 、(1)、全角数字）', () => {
    expect(parseConditionText('① 残土処分\n2. 水道\n(3) 電気\n１２、夜間\n⑱交通誘導員')).toEqual(['残土処分', '水道', '電気', '夜間', '交通誘導員']);
  });
  it('文中の数字や BOM は残さない／壊さない', () => {
    expect(parseConditionText('\uFEFF作業時間は8時～17時\n10t車が進入できること')).toEqual(['作業時間は8時～17時', '10t車が進入できること']);
  });
});
