// 画面に出すエラー文の単体テスト（#88）。DB の内部の文言を画面に出さないことを確かめる。実行: npm test
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GENERIC_LOAD_ERROR, knownErrorMessage, loadErrorMessage, UserFacingError } from "../lib/error-messages.ts";

const messages = { INSUFFICIENT_STOCK: "更新後の在庫が不足します。", TARGET_NOT_FOUND: "対象が見つからないか、操作する権限がありません。" };

describe("knownErrorMessage", () => {
  it("RPC のエラーコードが対応表にあれば、その文を返す", () => {
    assert.equal(knownErrorMessage({ message: "INSUFFICIENT_STOCK", code: "P0001" }, messages), "更新後の在庫が不足します。");
  });
  it("PostgreSQL のエラーコードの対応表も使える", () => {
    assert.equal(knownErrorMessage({ message: "duplicate key value violates unique constraint \"solvents_cas_number_key\"", code: "23505" }, messages, { "23505": "このCAS番号はすでに登録されています。" }), "このCAS番号はすでに登録されています。");
  });
  it("対応表にないエラーは null（内部の文言を返さない）", () => {
    assert.equal(knownErrorMessage({ message: "permission denied for table inventory_logs", code: "42501" }, messages), null);
    assert.equal(knownErrorMessage({ message: "", code: "" }, messages), null);
    assert.equal(knownErrorMessage(null, messages), null);
  });
  it("オブジェクトの組み込みの名前（constructor など）を対応表と取り違えない", () => {
    assert.equal(knownErrorMessage({ message: "constructor" }, messages), null);
    assert.equal(knownErrorMessage({ message: "toString" }, messages), null);
  });
});

describe("loadErrorMessage", () => {
  it("アプリが書いた文はそのまま出す", () => {
    assert.equal(loadErrorMessage(new UserFacingError("換算・予測設定を取得できません。もう一度読み込んでください。")), "換算・予測設定を取得できません。もう一度読み込んでください。");
  });
  it("DB や通信のエラーは汎用の文にする", () => {
    assert.equal(loadErrorMessage(new Error("relation \"public.rooms\" does not exist")), GENERIC_LOAD_ERROR);
    assert.equal(loadErrorMessage({ message: "JWT expired", code: "PGRST301" }), GENERIC_LOAD_ERROR);
    assert.equal(loadErrorMessage("unexpected"), GENERIC_LOAD_ERROR);
  });
});
