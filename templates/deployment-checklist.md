# Deployment Checklist — <env> <release>

- **Release:** <version> | **Env:** staging|production | **Date:** <YYYY-MM-DD>
- **Executor:** Vikram | **PO approval (prod):** [ ] obtained — <ref>

## Pre-deploy
- [ ] merged commit + tag identified
- [ ] migrations reviewed, backup/snapshot fresh
- [ ] rollback plan attached (templates/rollback-plan.md)
- [ ] config/env vars confirmed (no secrets in repo)
- [ ] previous release artifact retained for rollback

## Deploy
- [ ] migrations applied (expand→migrate→contract order)
- [ ] app deployed, health + ready green

## Smoke tests
- [ ] /health, /ready
- [ ] public home + a public match page load
- [ ] OTP request works (or fixed OTP in non-prod)
- [ ] score a test delivery end-to-end (staging/test match)
- [ ] socket broadcast received

## Post-deploy
- [ ] error rate normal (15 min watch)
- [ ] release notes published; traceability release fields updated
- [ ] DECISION_LOG / release log updated
