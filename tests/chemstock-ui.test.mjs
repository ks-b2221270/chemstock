// 画面の純粋なロジック（数量の換算・入力の検証・表示の書式）の単体テスト。
// Node の型除去で lib/chemstock-ui.ts を直接読み込む（Node 22.18 以上）。実行: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatAmount, formatRatio, formatSignedAmount, isThresholdInput, makesMidwayNegative, movementAmount, toLitres } from "../lib/chemstock-ui.ts";

const settings = { warningRatio: 0.8, forecastWindowDays: 30, unitGalToL: 3.785, unitTokanToL: 18 };

describe("toLitres", () => {
  it("L はそのまま、gal と斗缶は設定の換算係数を掛ける", () => {
    assert.equal(toLitres(2, "L", settings), 2);
    assert.equal(toLitres(2, "gal", settings), 7.57);
    assert.equal(toLitres(2, "斗缶", settings), 36);
  });
});

describe("movementAmount（数量の入力）", () => {
  it("正の数を L に換算し、小数第2位に丸める", () => {
    assert.equal(movementAmount("1.5", "L", settings), 1.5);
    assert.equal(movementAmount("1", "gal", settings), 3.79);
    assert.equal(movementAmount("0.5", "斗缶", settings), 9);
  });
  it("0・負の数・数値でない入力・桁の多すぎる入力は受け付けない", () => {
    for (const value of ["", "0", "0.00", "-1", "abc", "1e3", "1.23456", " 1", "1,000"]) {
      assert.equal(movementAmount(value, "L", settings), null, value);
    }
  });
  it("L に換算して 0.01 L 未満になる量と、上限以上の量は受け付けない", () => {
    assert.equal(movementAmount("0.001", "L", settings), null);
    assert.equal(movementAmount("100000000", "L", settings), null);
  });
});

describe("isThresholdInput（下限値の入力）", () => {
  it("空欄（解除）と、0以上・小数第2位までの数値を受け付ける", () => {
    for (const value of ["", "  ", "0", "5", "5.5", "12.25"]) assert.equal(isThresholdInput(value), true, value);
  });
  it("負の数・小数第3位以下・数値でない入力は受け付けない", () => {
    for (const value of ["-1", "1.234", "abc", "1e2"]) assert.equal(isThresholdInput(value), false, value);
  });
});

describe("formatAmount / formatSignedAmount（量の表示）", () => {
  it("小数第2位まで・桁区切り付きで出す", () => {
    assert.equal(formatAmount(2), "2.00 L");
    assert.equal(formatAmount(1234.5), "1,234.50 L");
    assert.equal(formatAmount(0), "0.00 L");
  });
  it("負の値は U+2212 の「−」で出し、丸めて 0 になる値に符号を付けない", () => {
    assert.equal(formatAmount(-1.5), "−1.50 L");
    assert.equal(formatAmount(-0.001), "0.00 L");
  });
  it("入出庫の量は符号を付ける", () => {
    assert.equal(formatSignedAmount(2), "+2.00 L");
    assert.equal(formatSignedAmount(-1.5), "−1.50 L");
    assert.equal(formatSignedAmount(0), "0.00 L");
  });
});

describe("formatRatio（指定数量の倍率）", () => {
  it("小数第3位まで出し、端数は切り捨てる", () => {
    assert.equal(formatRatio(1.0874), "1.087");
    assert.equal(formatRatio(0.1339), "0.133");
    assert.equal(formatRatio(1), "1.000");
  });
  it("基準に届いていない値を「1.000」と出さない", () => {
    assert.equal(formatRatio(0.99996), "0.999");
  });
});

describe("makesMidwayNegative（#101）", () => {
  it("変更後に途中の残量が負になるときだけ注意する", () => {
    assert.equal(makesMidwayNegative({ minBefore: 0, minAfter: -3 }), true);
    assert.equal(makesMidwayNegative({ minBefore: 2, minAfter: 0 }), false);
    assert.equal(makesMidwayNegative({ minBefore: 5, minAfter: 1 }), false);
  });
  it("もともと負の期間があるときは、今より深くなる場合だけ注意する", () => {
    assert.equal(makesMidwayNegative({ minBefore: -2, minAfter: -2 }), false);
    assert.equal(makesMidwayNegative({ minBefore: -2, minAfter: -1 }), false);
    assert.equal(makesMidwayNegative({ minBefore: -2, minAfter: -4 }), true);
  });
});
