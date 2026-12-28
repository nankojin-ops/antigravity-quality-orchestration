---
name: task-intake
description: Clarifies engineering task scope, constraints, assumptions, risk, and verifiable acceptance criteria before implementation.
---

# Task Intake and Traceability

## 目的
要求を実装可能・検証可能な仕様へ変換する。曖昧さを勝手に埋めない。

## 手順
1. 目的、利用者、ユースケース、現状の問題を特定する。
2. 機能要件、非機能要件、制約、対象外を分離する。
3. 既存仕様・リポジトリ規約・互換性要件と衝突しないか確認する。
4. 曖昧な点は「仮定」「未決事項」として記録する。
5. 各要件を観測可能な受入条件へ変換する。
6. 要件IDを付け、設計・タスク・テスト・結果へ追跡できるようにする。
7. 要件定義（`task-brief.md`）の作成完了後、設計へ進む前に必ずユーザーレビューを依頼し、明示的な承認を得る。

## 受入条件の書き方
「〜できる」だけで終わらず、前提・入力・操作・期待結果・失敗時の期待動作を含める。数値閾値は根拠がある場合だけ設定する。

## 出力
要件一覧、制約、仮定、対象外、リスク、受入条件、未決事項。

## ユーザーレビュー（Preflight 必須ゲート）
1. `task-brief.md` を作成したら（この時点では `User review: PENDING`）、要件定義の要点（背景・目的、対象範囲/対象外、機能・非機能要件、受入条件 `AC-xxx`、リスク、仮定・未決事項）をユーザーへ提示し、レビューと承認または修正指示を求める。
2. `Stop` Hook による自動継続を防ぐため、`node .agents/harness/harness.mjs block --reason "要件定義のユーザーレビュー待ち"` を実行して安全に一時停止する。
3. ユーザーから修正依頼があった場合は `node .agents/harness/harness.mjs resume` で再開し、`task-brief.md` を修正（必要に応じ `User review: RevisionRequested` を経過記録）した上で再度ユーザーレビューを依頼し、再び `block` で待機する。
4. ユーザーから明示的な承認を得たら、`node .agents/harness/harness.mjs resume` を実行し、`task-brief.md` に `User review: Approved`（補足なし）および `## User review record` を記入する。
5. **禁止事項**：ユーザーの明示的な承認なしに、エージェントが独断で `User review: Approved` へ書き換えてはならない。

## ハーネス連携（Preflight）
- 親エージェントは事前に `node .agents/harness/harness.mjs init --task-id <task-id> --title "<概要>"` を実行し、既存未コミット変更の保護と `.gitignore` 除外設定を確立する。
- `task-brief.md` にはベースブランチ、納品予定ブランチ、リモート名（既定 `origin`）も記録する。
- ユーザーレビューで承認を得て `User review: Approved` を記録した後、`node .agents/harness/harness.mjs gate-check --gate preflight` の合格を確認してから Gate A へ進む。
