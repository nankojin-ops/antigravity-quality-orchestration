# Antigravity Quality-Gated Orchestration Pack (v2.0.0)

親エージェント + Subagent 構成向けの、**Antigravity Hooks + 決定論的CLIハーネス + GitHub自動コミット＆プッシュ（Gate F）** 統合テンプレートです。

## このパックで実現すること

- 親エージェントを唯一のオーケストレーター／品質ゲート責任者にする。
- Antigravity `hooks.json`（`SessionStart` / `PreToolUse` / `PostToolUse` / `Stop`）と Node.js ハーネスCLI（`harness.mjs`）により、ルール遵守・差分凍結・各種ループ上限／サーキットブレーカー・`review.diff` 削除を機械的に強制する。
- 要件定義（`task-brief.md`）完了時点で `harness.mjs block` により一時停止してユーザーレビューを受け、`User review: Approved` を機械検証してから設計（Gate A）へ進む。
- 設計者と設計チャレンジャーを分け、実装前に設計の弱点を洗い出す。
- QAテスト設計者には実装コードを見せず、要求から先にテスト観点を作らせる。
- 実装完了後に変更を凍結し、コードレビュー・セキュリティレビュー・検証監査を独立したSubagentで並列実行する。
- Gate E 合格後、`review.diff` を物理削除＋`.gitignore` 除外した上で、本番コード・テストのみを自動コミットし、GitHub へ自動プッシュ（Gate F）する。
  - **ハイブリッドブランチ運用**：`main` / `master`（または detached HEAD）上の場合のみ作業ブランチ `agent/<task-id>` を自動作成してプッシュし、既存作業ブランチ上ならそのままプッシュ（`--force` 全面禁止）。
  - **既存変更隔離**：タスク開始前からのユーザー未コミット変更（`existingDirtyFiles`）は自動検出し、破壊もコミット混入もさせない。

## ディレクトリ構成

```text
.agents/
  AGENTS.md                    # 親エージェントの常時ルール
  hooks.json                   # Antigravity ライフサイクルフック定義
  harness/
    config.json                # ハーネス設定（保護ブランチ・除外パターン・各種上限等）
    harness.mjs                # 決定論的ゲート管理・リリースCLI
    lib/
      common.mjs               # パス・設定・状態管理・安全Gitラッパー
      policy.mjs               # PreToolUseガード・シークレット検査・マスク
      git-ops.mjs              # 凍結・review.diff生成/削除・ハイブリッドrelease
      gates.mjs                # Gate preflight / A〜F の決定論的バリデータ
    hooks/
      session-start.mjs        # SessionStart フック
      pre-tool-use.mjs         # PreToolUse フック
      post-tool-use.mjs        # PostToolUse 監査ログフック
      stop-gate.mjs            # Stop フック（未完了終了ブロック＋停滞時サーキットブレーカー）
    tests/
      harness.test.mjs         # 統合テストスイート（node:test）
  agents/                      # カスタムSubagent定義（9種）
  skills/                      # Agent Skills（13種: quality-harness, release-delivery 追加）

START_PROMPT.md                # 親エージェントへの起動指示
RUNBOOK.md                     # 親エージェント向け運用手順書
TEMPLATES/                     # タスクごとに複製する記録テンプレート（7種）
manifest.json                  # パックメタデータ
```

## 動作要件と導入手順

- **必須ランタイム**：Git 2.x 以上、Node.js 18 以上（外部 npm 依存パッケージ不要・標準ライブラリのみで動作）。
- 導入手順：
  1. 本パックの中身を対象 Git リポジトリのルートへ配置します（既存の `.agents/AGENTS.md` / `.agents/hooks.json` がある場合は上書きせず統合してください）。
  2. Git リモート（`origin`）と認証（SSH または Git Credential Manager / HTTPS トークン）が設定されていることを確認します。
  3. 親エージェントに `START_PROMPT.md` の内容を渡し、対象タスクを記入して開始します。

## 自己診断テストの実行

本パック自体のハーネスCLI・Hooks・GitHubリリース擬似E2Eテストは以下で実行できます（外部ネットワーク不要）：

```bash
node --test .agents/harness/tests/harness.test.mjs
```

## 実装上の前提・注意

- `qa-test-designer` は `tools: []`（実装ブラインド強制・親が資料本文を直接渡す）、`code-reviewer` / `security-reviewer` は `view_file` / `grep_search` / `find_by_name` のみ（読み取り専用）、`qa-engineer` / `verification-auditor` は読み取り系 + `run_command`（非破壊コマンド限定）の構成です。
- 品質記録（`artifacts/agent-quality/`）および一時差分（`review.diff`）は自動で `.gitignore`（既存変更がある場合は `.git/info/exclude`、worktree対応）へ登録され、`release` 実行時に `review.diff` は物理削除されるため、コミットには本番コード・テスト（および初回のみ自動追記された `.gitignore`）だけが含まれます。
- モデルの具体名は固定せず `pro` / `inherit` ティア指定を使用しています。環境で `pro` が使えない場合は `inherit` へ置き換えてください。
- **ループ防止・サーキットブレーカー**：Gate A（設計反証）・Gate C（実装↔QA）の差し戻しは各最大2回、Gate E の修正サイクルは最大3回を上限としています。さらに、`stop-gate.mjs` は同一理由の連続超過（`maxRepeatedStopReason`: 既定2回）または累計超過（`maxStopContinuations`: 既定5回）、`gate-check` は連続失敗（`maxConsecutiveGateFailures`: 既定5回）で自動的に `ESCALATED` へ遷移し停止します。`ESCALATED` 状態のタスクは人間の確認後に `resume --force`（または `init --force`）でのみ再開でき、修正サイクル上限超過後に追加修正を許可する場合は `resume --force --extra-cycles <n>` で `cycleCount` の監査記録を保持したまま `maxRemediationCycles` を加算できます。

## 公式ドキュメント

- Agent Skills: https://antigravity.google/docs/skills
- Custom Subagents: https://antigravity.google/docs/subagents?tab=cli
- Rules: https://antigravity.google/docs/rules
- Hooks: https://antigravity.google/docs/hooks
