# 実行Runbook（親エージェント向け・v2.0.0 ハーネス統合版）

## 1. タスク開始と品質記録の初期化

```bash
node .agents/harness/harness.mjs init --task-id <task-id> --title "<タスク概要>"
```

- `artifacts/agent-quality/<task-id>/` を作成し、`TEMPLATES/` を複製して `logs/` と `harness-state.json` を生成する。
- タスク開始前からの未コミット変更（`existingDirtyFiles`）を自動記録し、タスク変更およびコミット対象から隔離する。
- `.gitignore`（既存dirty時は `.git/info/exclude`）へ `review.diff`、`**/review.diff`、`artifacts/agent-quality/` を自動追記する。

## 2. Subagentの呼び出し順とゲート検証

| 段階 | ゲート | Subagent | ハーネス操作 | 変更権限 |
|---|---|---|---|---|
| 初期化・要件定義 | Preflight | (親) → ユーザーレビュー | `init`, `block`（レビュー待ち）, `resume`, `gate-check --gate preflight` | 品質記録のみ |
| 設計 | Gate A | `system-architect` → `design-challenger` | `gate-check --gate A` | なし |
| 計画/QA設計 | Gate B | `tech-lead` & `qa-test-designer` | `gate-check --gate B` | なし（`qa-test-designer` は `tools: []` のため資料本文を直接渡す） |
| 実装/QA実行 | Gate C | `implementer` → `qa-engineer` | `freeze`, `gate-check --gate C` | `implementer`: 実装範囲のみ（commit/push禁止）<br>`qa-engineer`: 読み取り + 非破壊コマンド |
| レビュー/監査 | Gate D | `code-reviewer`, `security-reviewer`, `verification-auditor` | `verify-freeze`, `verify-run`, `gate-check --gate D` | レビュアー: 読み取り専用<br>Auditor: 読み取り + 非破壊コマンド |
| 修正ループ | Gate E | (親) → `implementer` → 再レビュー | `unfreeze --reason remediation`, `gate-check --gate E` | `unfreeze` 後に実装範囲のみ（最大3回） |
| 納品 | Gate F | (親 / ハーネスCLI) | `release`, `gate-check --gate F` | `review.diff` 削除・コミット・GitHubプッシュ |

## 3. ハーネスCLIコマンド早見表

| コマンド | 用途 |
|---|---|
| `node .agents/harness/harness.mjs status [--json]` | 現在タスク・ゲート・凍結・ブランチ・残存 `review.diff` 確認 |
| `node .agents/harness/harness.mjs gate-check --gate <preflight\|A\|B\|C\|D\|E\|F>` | ゲート要件の機械検証（未達時は非ゼロ終了） |
| `node .agents/harness/harness.mjs freeze` | タスク変更から `review.diff` を生成し `Frozen tree hash` で凍結 |
| `node .agents/harness/harness.mjs verify-freeze` | 現在の作業ツリーが凍結スナップショットと一致するか検証 |
| `node .agents/harness/harness.mjs verify-run --check <name> --cmd "<cmd>"` | 非破壊検査を実行し `logs/<check>-round<N>.log` へ自動保存 |
| `node .agents/harness/harness.mjs unfreeze --reason remediation` | 修正サイクル用に凍結解除（3回超過・4回目で自動 `ESCALATED`） |
| `node .agents/harness/harness.mjs cleanup-diff` | `review.diff` を物理削除し Git index からも除外 |
| `node .agents/harness/harness.mjs release --commit-message "<msg>"` | Gate F 一括実行（`--dry-run` / `--push-only` 対応） |
| `node .agents/harness/harness.mjs block --reason "<理由>"` | 外部要因・認証待ち等で安全に一時停止（`Stop` Hook解除） |
| `node .agents/harness/harness.mjs resume` | `BLOCKED` / `ESCALATED` から `IN_PROGRESS` へ復帰 |
| `node .agents/harness/harness.mjs escalate --reason "<理由>"` | 人間エスカレーション状態へ確定（`Stop` Hook解除） |

## 4. Antigravity Lifecycle Hooks（`.agents/hooks.json`）

- `SessionStart`: 進行中タスクがある場合、起動時にタスクID・現在ゲート・凍結状態を注入する。
- `PreToolUse`:
  - `frozen === true` の間、`artifacts/agent-quality/<task-id>/` 外のファイル変更や破壊的シェルコマンドを `deny`。
  - `git reset --hard`, `git push --force`, `git clean -f`, `review.diff` の手動編集・ステージング、およびアクティブタスク中の直接 `git commit`/`git push`/`git add -A` を `deny`。
  - タスク開始前から存在したユーザー変更ファイルへの書き込みには `force_ask` で確認を要求。
- `PostToolUse`: ツール実行履歴を秘密情報マスク付きで `logs/harness-audit.jsonl` に記録する。
- `Stop`: タスクが `IN_PROGRESS` のまま Gate F 完了・`block`・`escalate` せずに終了しようとした場合、`decision: "continue"` で継続を強制する（`continuationActive: true` や `fullyIdle: false` 等は安全に通過）。

## 5. レビューの独立性と判定ルール

- レビュアーへ渡すもの：task brief、受入条件、承認済み設計、テストマトリクス、対象revision、`Frozen tree hash`、`review.diff`、関連ソース、QAログ。
- レビュアーへ渡さないもの：実装者の自己評価、意図の説明、親が先に付けた「問題なし」の結論。
- `findings.md` には `code-reviewer verdict` と `security-reviewer verdict` を記入し、`verification.md` には `Target revision`、`Frozen tree hash`、`Auditor verdict` を必ず記入する。

## 6. Gate F（GitHub 自動コミット＆プッシュ）と障害復旧

1. `release --dry-run` で対象ファイル・ブランチ・リモートを確認する。
2. `release --commit-message "<日本語コミットメッセージ>"` を実行する：
   - **ハイブリッドブランチ規則**：現在 `main` / `master`（または detached HEAD）なら `agent/<task-id>` ブランチを自動作成。既に作業ブランチ上ならそのまま使用。
   - **`review.diff` 処理**：事前検査に合格した後に物理削除＋Git index除外＋`.gitignore`（既存dirty時は `.git/info/exclude`）除外保証。
   - **コミット対象**：タスクで変更した本番コード・テストのみ（初回のみ自動追記された `.gitignore` を含む。`artifacts/agent-quality/` と `existingDirtyFiles` は除外。既存 `.git/index` のユーザー事前ステージ変更も保持）。シークレット検出時は副作用前に中断。
   - **プッシュ検証**：`git push -u <remote> <branch>` と `git ls-remote` で反映確認し、`acceptance.md` と `harness-state.json` を `COMPLETED` に更新。
3. **リモート未設定・認証エラー・競合時の復旧**：
   - ローカルコミット後にプッシュ失敗した場合、コミットは保持されたまま `BLOCKED` になる。
   - リモート登録・認証設定、または競合時の `git pull --rebase <remote> <branch>` 解消後に以下を実行して復旧する（rebase 後の最新 HEAD SHA へ自動追従）：
     ```bash
     node .agents/harness/harness.mjs resume
     node .agents/harness/harness.mjs release --push-only
     ```
