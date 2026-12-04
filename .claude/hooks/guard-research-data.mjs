// PreToolUse hook: any tool call that may mutate research data needs explicit owner confirmation.
//   - Edit / Write / MultiEdit / NotebookEdit on src/data/** or public/research-data/**;
//   - Bash commands classified by lib/research-data-guard.mjs (shell mutation syntax, git tree operations, and programs
//     that write research data — package scripts expanded, script sources scanned, known writers registry).
// On a finding it returns permissionDecision "ask" with the reasons; otherwise it stays silent (normal permission flow).
import path from "node:path";
import { classifyCommand, createContext, isProtectedRelative, toRelative } from "./lib/research-data-guard.mjs";

const EXEMPTIONS = [
  [/^src\/data\/release\.json$/, "（仅限发布流程 release skill）"],
  [/^src\/data\/events\/news_.*\.json$/, "（仅限每周新闻流程 weekly-news-update skill）"],
  [/^src\/data\/data-refresh\//, "（仅限官方数据刷新流程 official-data-refresh skill）"],
];

function ask(reason) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: reason } }));
}

let raw = "";
process.stdin.on("data", (chunk) => { raw += chunk; });
process.stdin.on("end", () => {
  let payload = {};
  try { payload = JSON.parse(raw || "{}"); } catch { process.exit(0); }
  const root = process.env.CLAUDE_PROJECT_DIR ?? payload.cwd ?? process.cwd();
  const input = payload.tool_input ?? {};

  if (payload.tool_name === "Bash") {
    const command = String(input.command ?? "");
    let reasons = [];
    try { reasons = classifyCommand(command, createContext(root, payload.cwd ?? root)); } catch (error) { reasons = [`guard could not analyse the command (${error.message})`]; }
    if (!reasons.length) process.exit(0);
    ask(`此命令可能修改研究数据，请按 AGENTS.md 核对授权范围。 / Confirm the command belongs to an approved research workflow.\n- ${reasons.slice(0, 8).join("\n- ")}`);
    return;
  }

  const target = input.file_path ?? input.notebook_path ?? "";
  if (!target) process.exit(0);
  const relative = toRelative(root, path.resolve(payload.cwd ?? root, target));
  if (!isProtectedRelative(relative)) process.exit(0);
  const exempt = EXEMPTIONS.find(([re]) => re.test(relative))?.[1] ?? "";
  ask(`即将修改受保护文件 ${relative}${exempt}。请按 AGENTS.md 核对授权范围。 / Confirm this edit belongs to an approved research workflow.`);
});
