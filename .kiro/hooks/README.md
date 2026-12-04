# Agent hooks

Hooks in this directory document automated checks used during spec-driven development:

- `on-save-typecheck-test.kiro.hook`: Runs `npm run typecheck && npm test` whenever TypeScript source files under `src/` or `examples/backend-api/` are edited.
- `on-spec-sync.kiro.hook`: Prompts to verify `.kiro/specs/*/tasks.md` checkboxes stay aligned with implemented code and passing tests whenever spec files are updated.
