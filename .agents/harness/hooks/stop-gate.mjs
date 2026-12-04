import {
  appendAuditLog,
  loadConfig,
  readActiveTask,
  readStdinJson,
  resolveRepoRoot,
} from '../lib/common.mjs';
import { validateGate } from '../lib/gates.mjs';
import { findReviewDiffFiles } from '../lib/policy.mjs';

function main() {
  const payload = readStdinJson();

  if (payload?.terminationReason && payload.terminationReason !== 'NO_TOOL_CALL') {
    process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
    return;
  }

  if (payload?.fullyIdle === false) {
    process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
    return;
  }

  if (payload?.continuationActive === true) {
    process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
    return;
  }

  const hint = payload?.workspacePaths?.[0] || payload?.cwd || process.cwd();
  const repoRoot = resolveRepoRoot(hint);
  const config = loadConfig(repoRoot);
  const activeState = readActiveTask(repoRoot, config);

  if (!activeState || activeState.status !== 'IN_PROGRESS') {
    process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
    return;
  }

  const gateE = validateGate(repoRoot, config, activeState, 'E');
  const remainingDiffs = findReviewDiffFiles(repoRoot, config);

  let reason = '';
  if (!gateE.ok) {
    const firstErr = gateE.errors[0] || `Gate ${activeState.currentGate} 未完了`;
    reason = `品質ゲートタスク "${activeState.taskId}" がまだ完了していません (Current Gate: ${activeState.currentGate}, Frozen: ${activeState.frozen}, 理由: ${firstErr})。手順を最後まで進めるか、停止が必要な場合は "node .agents/harness/harness.mjs block --reason ..." または "escalate --reason ..." を実行してください。`;
  } else if (remainingDiffs.length > 0) {
    reason = `Gate E は合格していますが review.diff (${remainingDiffs.join(', ')}) が残存しています。"node .agents/harness/harness.mjs release --task-id ${activeState.taskId}" を実行して review.diff 削除・コミット・GitHubプッシュを完了してください。`;
  } else if (activeState.gates?.F !== 'passed') {
    reason = `Gate E まで合格済みですが Gate F（自動コミット＆GitHubプッシュ）が未完了です。"node .agents/harness/harness.mjs release --task-id ${activeState.taskId}" を実行してください。停止が必要な場合は "block" を実行してください。`;
  } else {
    process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
    return;
  }

  appendAuditLog(repoRoot, config, activeState.taskId, {
    event: 'stop-gate-continue',
    currentGate: activeState.currentGate,
    reason,
  });

  process.stdout.write(
    `${JSON.stringify({
      decision: 'continue',
      reason,
    })}\n`
  );
}

try {
  main();
} catch {
  process.stdout.write(`${JSON.stringify({ decision: 'allow' })}\n`);
}
