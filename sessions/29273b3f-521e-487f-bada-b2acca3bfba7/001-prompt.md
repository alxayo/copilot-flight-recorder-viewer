# User Prompt

Thoroughly explore the AgentAudit codebase at c:\code\AgentAudit. I need to understand:

1. The full application architecture - it's a web app with a Vite frontend (React/TypeScript) and a server backend
2. ALL source files - read every file completely:
   - server/index.ts, server/routes/search.ts, server/routes/sessions.ts, server/services/git.ts
   - src/App.tsx, src/main.tsx, src/index.css
   - All components: DiffViewer.tsx, Layout.tsx, PromptViewer.tsx, RepoSelector.tsx, SearchBar.tsx, SessionCard.tsx, Timeline.tsx, TimelineEvent.tsx, TranscriptViewer.tsx
   - All lib files: api.ts, utils.ts
   - All pages: DashboardPage.tsx, SessionPage.tsx
   - Config files: package.json, tsconfig.json, tsconfig.server.json, vite.config.ts, index.html
   - Spec files: spec/audit-system.md, spec/plan.md

3. The data model - what types/interfaces are used, how sessions/events/diffs are structured
4. The API endpoints - what routes exist and what data they return
5. The git service - how it interacts with the audit repo
6. The current UI components and pages - what views exist today

Return the COMPLETE contents of every file. This is critical for building an implementation plan. Do not summarize - I need the actual code.
