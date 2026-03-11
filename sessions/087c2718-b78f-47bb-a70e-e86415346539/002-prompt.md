# User Prompt

The system, that is. Using the hooks in order to track the changes and the gate repo has been updated and now it's going to have additional file added that would allow cross referencing the information between the original repo and the files that are there as well as the report that's keeping the audit log. So I want you to update the existing application and build a plan. How can be we visualize the current source code repo and kind of a cross reference this and link the files to the actual sessions. So there should be two views 1 where the focus is the main repo and for each file change or each commit there is a cross reference to the specific session and the contacts from the audit repo. Should be a second view. Where the main repo that we are exploring is the audit repo and then the information for the cross reference is being used in order to visualize. The actual files that has been changed and the specific commits that are there. So in this respect rather than using one single repo, there will be access to either to repos or it would be 1 repo where we have all the source. And as part of this report there is an audit branch and inside of this audit branch that will be. All the session details, so I'll paste some additional context here. Just explore it and build a plan how we can implement and visualize those changes.

feat: add metadata sidecar files for audit-to-source cross-referencing

Each PostToolUse event now writes a .meta.json alongside the .patch file,
capturing workspace git state (HEAD commit hash, file content hash) at
edit time. This enables correlating audit sessions with source repo
commits without touching source code.

Changes:
- commit-changes.sh: capture workspaceHead and fileContentHash, write
  NNN-changes.meta.json, bundle both files into a single audit commit
- commit-changes.ps1: mirror the same logic for Windows
- README.md: document .meta.json schema, correlation workflow, and
  example jq queries; update audit repo structure diagram



  Plan: Metadata Sidecar Files for Audit Γåö Source Cross-Referencing
Extend the existing PostToolUse hook (commit-changes.sh / commit-changes.ps1) to write a .meta.json sidecar alongside each .patch file. The metadata captures workspace git state (HEAD hash + file content hash) enabling cross-referencing audit sessions to source repo commits ΓÇö without touching source code.

Key insight: Copilot doesn't commit ΓÇö it edits the working tree. workspaceHead records the baseline commit the diff is relative to. When the user eventually commits, the parent of that commit matches workspaceHead, linking the two repos.

Steps
Phase 1: Modify commit-changes.sh (single file, ~15 new lines)

After writing the .patch file and before audit_commit, add:
Capture WORKSPACE_HEAD via git -C "$HOOK_CWD" rev-parse HEAD
Capture FILE_CONTENT_HASH via git hash-object "$FILE_PATH" (null for delete_file)
Build JSON with jq -n --arg (safe escaping)
Write ${COUNTER}-changes.meta.json to session dir
Stage the meta file before calling audit_commit ΓÇö bundles both into one audit commit
Phase 2: Modify commit-changes.ps1 (parallel with Phase 1)
2. Mirror same logic in PowerShell using [PSCustomObject] ΓåÆ ConvertTo-Json ΓåÆ Set-Content, stage before New-AuditCommit

Phase 3: Documentation (depends on 1+2)
3. Add a section to README.md documenting the .meta.json format and example cross-reference query

Meta.json schema
Relevant files
commit-changes.sh ΓÇö Insert after echo "$DIFF" > "$SDIR/$FILENAME" and before audit_commit. Reuses existing variables: $SESSION_ID, $HOOK_CWD, $TIMESTAMP, $TOOL_NAME, $FILE_PATH, $COUNTER, $FILENAME
commit-changes.ps1 ΓÇö Insert after Set-Content -Path $destPath and before New-AuditCommit. Reuses: $script:SessionId, $script:HookCwd, $script:Timestamp, $toolName, $affectedFile, $counter, $fileName
audit-common.sh ΓÇö No changes. audit_commit() reused as-is
audit-common.ps1 ΓÇö No changes. New-AuditCommit reused
README.md ΓÇö Add cross-reference documentation
Verification
Both files in one commit: Simulate PostToolUse ΓåÆ check git log --stat in audit repo shows both .patch and .meta.json in a single commit
JSON validity: jq . on every .meta.json must parse
workspaceHead accuracy: Compare meta value against git log --oneline -1 in workspace ΓÇö must match
fileContentHash accuracy: Run git hash-object <file> and compare ΓÇö must match
Delete edge case: tool_name=delete_file ΓåÆ fileContentHash must be null
New file edge case: tool_name=create_file ΓåÆ fileContentHash populated, workspaceHead is the pre-creation HEAD
Cross-platform: Both bash and PowerShell produce identical JSON structure
Cross-reference query: jq -s '[.[] | {sessionId, filePath, workspaceHead}]' sessions/*/???-changes.meta.json returns queryable array
Decisions
Single audit commit per tool use (patch + meta together) ΓÇö not two separate commits
fileContentHash is null for deletes ΓÇö file doesn't exist post-deletion
JSON built with jq -n / ConvertTo-Json ΓÇö safe escaping, no injection risk
No changes to shared utilities or other hook scripts ΓÇö only commit-changes affected
Scope: Metadata sidecar only. Visualization tooling / query CLI is future work

meta.json schema
{
  "sessionId": "<session-id>",
  "filePath": "src/handler.ts",
  "workspaceHead": "<git rev-parse HEAD of workspace>",
  "fileContentHash": "<git hash-object of file after edit, or null for deletes>",
  "timestamp": "<ISO-8601 from hook input>",
  "toolName": "replace_string_in_file",
  "patchFile": "003-changes.patch"
}
