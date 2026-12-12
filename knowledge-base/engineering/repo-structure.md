---
article: KB-ENG-REPO
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
related-specs: [SPEC-HLD]
---

# Repository Structure

```
apna11-sports/
  AGENTS.md                  # shared agent instructions (this project's rules)
  PRODUCT_OWNER_GUIDE.md     # how the PO operates the workflow
  .agents/skills/            # Arjun / Kavya / Vikram personas
  specs/                     # authoritative requirements (INDEX.md)
  knowledge-base/            # conventions & context (INDEX.md)
  decisions/                 # DECISION_LOG, open-questions, adr/
  workflows/                 # spec-sync + persona handoffs + examples
  traceability/              # requirements registry + RTM framework
  templates/                 # reusable doc templates
  apps/                      # (future) api (NestJS), web (Next.js PWA)
  packages/                  # (future) scoring-engine, shared-types, config
  infrastructure/            # (future) compose/IaC — none yet
  .github/                   # PR template; workflows when CI exists
```

## Module-boundary rules (when code exists)

- `apps/api` modules communicate via service interfaces; no cross-module
  Prisma access.
- `packages/scoring-engine` imports nothing from apps or node_modules.
- `packages/shared-types` is the only allowed web↔api contract share.

## Documentation rules

- Requirement IDs immutable; spec files own their prefix range only.
- `traceability/requirements.yaml` is generated — never hand-edit.
- Keep docs concise; bloat is a defect here too.
