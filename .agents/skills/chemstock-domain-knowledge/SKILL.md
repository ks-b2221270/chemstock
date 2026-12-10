---
name: chemstock-domain-knowledge
description: ChemStock（大学の研究室・溶媒庫向け溶媒在庫管理システム）のドメイン知識リファレンス。溶媒・在庫・研究室・指定数量まわりのデータモデル、業務ルール、UI/UXデザイン規範、消防法上の危険物・指定数量に関する法令知識をまとめる。このリポジトリでコード実装、DB/API設計、画面設計、要件定義、DX構想の議論を行う際は必ず参照すること。「溶媒」「在庫」「研究室」「溶媒庫」「指定数量」「消防法」「危険物」「入出庫」「棚卸」といった単語が出た時、または docs/ER図.md・docs/UI案.md・docs/DX構想.md に関わる変更を検討する時は積極的に使う。既存の業務ルールやデザイントークンと矛盾する提案をしないためのガードレールとして機能する。
---

# ChemStock ドメイン知識（参照先の案内）

このスキルの正は **`.claude/skills/chemstock-domain-knowledge/`** にある（#56 で 1 か所にまとめた）。
このファイルは、`.agents/skills/` を読むエージェント（Codex など）のための案内で、内容は持たない。

作業の前に、次の 2 つを読むこと。

- `.claude/skills/chemstock-domain-knowledge/SKILL.md`（データモデル・業務ルール・UI/UX 規範）
- `.claude/skills/chemstock-domain-knowledge/references/fire-law.md`（消防法・指定数量）

スキルを直すときは `.claude/skills/` 側だけを編集する。ここに内容を書き足さない。
