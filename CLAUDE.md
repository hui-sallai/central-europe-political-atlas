@AGENTS.md

Claude checks edits and shell commands for likely writes to the protected data trees before execution. Approve writes only within the authorized workflow. Static checks can miss indirect writes, so always review the final diff and untracked files. Use `research-boundary-reviewer` for changes to research interpretation or data display.
