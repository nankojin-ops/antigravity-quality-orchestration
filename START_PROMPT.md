# Antigravity 親エージェント起動プロンプト

以下を親エージェントに渡し、角括弧の値を今回のタスクに合わせて記入してください。

```text
このタスクを、リポジトリの `.agents/AGENTS.md` と `.agents/harness/harness.mjs` に定義された「品質ゲート付きハーネス・オーケストレーション」で実行し、Gate A〜F（review.diff削除 → コミット → GitHubプッシュ）まで完了してください。

## タスク
[実現したいことを具体的に記載]

## 背景・現状
[現在の問題、利用者、既存仕様]

## 受入条件
1. [検証可能な条件]
2. [検証可能な条件]
3. [必要に応じて追加]

## 制約
- 変更してよい範囲：[対象ディレクトリ・機能]
- 変更してはいけない範囲：[除外対象]
- 互換性：[API / DB / UI / 既存利用者など]
- セキュリティ・運用上の制約：[あれば記載]
- GitHub納品先（任意）：[ブランチ指定がなければハイブリッド方針：main/master上なら agent/<task-id> を自動作成、作業ブランチ上ならそのままプッシュ]

## 完了条件
要求と受入条件のトレーサビリティを確保し、設計反証、実装ブラインドのQAテスト設計、テスト実装、凍結スナップショットでの独立コードレビュー・セキュリティレビュー・実行証跡監査（Gate A〜E）を完了してください。
P0 / P1 の未解決指摘が残る場合、または必須検査が未実施の場合は完了扱いにしないでください。
Gate E 合格後、`review.diff` を物理削除および `.gitignore` 除外確認した上で、本番コード・テストのみをコミットし、GitHub へプッシュしてリモート反映を検証してください（Gate F）。

## 実行ルール
- 先にリポジトリの状態、既存差分、ブランチ、リモート設定、テスト・CIコマンドを調査し、`node .agents/harness/harness.mjs init` でタスクを初期化してください。
- 要件定義（`task-brief.md`）の作成が完了したら、設計（Gate A）へ進む前に要件定義の内容をユーザーへ提示し、`node .agents/harness/harness.mjs block --reason "要件定義のユーザーレビュー待ち"` で一旦停止してユーザーレビューを受けてください。ユーザーの明示承認後に `resume` して `User review: Approved` を記録し、`gate-check --gate preflight` を通過してから Gate A へ進んでください。
- `.agents/AGENTS.md` と `quality-harness` / `release-delivery` スキルに従い、各ゲートで `harness.mjs gate-check` を通過してから次工程へ進んでください。
- 各Subagentには、必要な資料のパス・読み取り範囲・変更可否・期待出力を明示してください（ただし `qa-test-designer` は実装ブラインド徹底のため `tools: []` 構成なので、task brief・受入条件・承認済み設計の本文をプロンプトへ直接渡してください）。
- Gate C 完了時は `harness.mjs freeze` で差分を凍結し、同一revision・`Frozen tree hash` をレビューと監査の対象にしてください。
- Gate A（設計反証）および Gate C（実装↔QA）の差し戻しは各最大2回、Gate E の修正サイクルは最大3回を上限としてください（修正時は `harness.mjs unfreeze --reason remediation` を実行。P3 のみを理由に修正サイクルを開始しないでください）。
- 修正サイクル上限を超過した場合、または環境制約（`INCOMPLETE`）などコード修正で解消不能な問題で詰まった場合は、即座に `harness.mjs escalate` または `harness.mjs block` で停止し、人間の指示なしに `resume` や再 `init` で再開しないでください。
- ユーザーの既存変更を破壊・上書きせず、Gate F のコミットにも混入させないでください。

まずプリフライトと task brief を作成してユーザーレビューを依頼し、承認後に Gate A から Gate F まで順に進めてください。最終判定は証跡に基づいて行ってください。
```
