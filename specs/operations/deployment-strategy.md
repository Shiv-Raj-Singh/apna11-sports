---
spec: SPEC-DEPLOY
title: Deployment Strategy & CI/CD Proposal
version: 0.1.0
status: Proposed
owner: Shiv Raj Singh
last-reviewed: 2026-12-12
---

# Deployment Strategy

**Nothing in this document is provisioned.** All options are proposals
awaiting the hosting decision (OQ-OPS-01).

## Environments

| Env | Purpose | Infra (proposed) |
|---|---|---|
| local | dev | Docker Compose: Postgres + app |
| staging | QA/review, smoke tests | cheapest viable hosted copy |
| production | real tournaments | see options below |

## CI/CD pipeline proposal (GitHub Actions)

```mermaid
flowchart LR
    PR[Pull request] --> CI["CI: lint, typecheck, unit + integration tests,<br/>build, secret scan, dependency audit,<br/>migration check, traceability check"]
    CI --> REVIEW["Vikram review + Kavya sign-off"]
    REVIEW --> MAIN[merge to main]
    MAIN --> STG["auto-deploy staging + smoke tests"]
    STG --> PROD["manual approval gate → production deploy"]
    PROD --> SMOKE[post-deploy smoke + health check]
```

- Quality gates per stage: [test-strategy](../testing/test-strategy.md).
- Production deploys require explicit PO approval (workflow `environment`
  protection rule = recommended GitHub-native mechanism).
- Rollback: previous container image redeploy; migrations are
  expand-migrate-contract so old code keeps working (see DR doc).

## AWS hosting options compared (decision open)

| Option | Rough cost/mo | Pros | Cons |
|---|---|---|---|
| **A. Single EC2 + Docker + managed Postgres (RDS t4g.micro)** | ~$20–35 | simple, full control, cheap | self-managed patching; single point |
| **B. App Runner / ECS Fargate + RDS** | ~$35–60 | managed deploys, easy CI | more cost, more AWS surface |
| **C. EC2 + self-hosted Postgres in Docker** | ~$10–15 | cheapest | you own backups/failover — risky for scoring data |
| **D. Non-AWS: Render/Railway/Fly + managed PG** | ~$0–25 | zero-ops, free tiers | vendor limits; DB free tiers volatile |

**Recommendation:** MVP → option D or A (cost) — but scoring-data
durability argues for managed Postgres wherever we land; decide at first
deploy with real numbers. Socket.IO needs sticky sessions/websocket
support — verify on chosen platform (App Runner and Render support ws;
Amplify-style static hosting does NOT run the API).

## Scaling path (deferred by design)

single instance → vertical bump → Redis socket adapter + 2 API tasks →
read replica for public views. Triggered by measured load, not
anticipation.

## Cost controls

- Budget alarm ($5) on whichever cloud is chosen.
- No paid services in MVP: free OTP alternative = messaging provider
  decision deferred (OQ-OPS-02); images on object storage only when needed.
