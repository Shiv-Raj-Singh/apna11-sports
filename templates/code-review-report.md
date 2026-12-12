# Code Review Report — <PR / commit>

- **Reviewer:** Vikram | **Date:** <YYYY-MM-DD>
- **PR:** <#n> | **Commit:** <sha> | **Req IDs:** <IDs> | **Spec commit:** <sha>
- **QA sign-off:** <id, commit-matched> ✓/✗

## Verdict
[ ] Approve+merge | [ ] Changes requested | [ ] Escalate to PO

## Gate check
- [ ] CI green on merge commit
- [ ] QA sign-off matches commit SHA
- [ ] all req IDs Approved at spec commit
- [ ] no unapproved behaviour

## Review findings
| # | Severity | Area | Finding | Route to |
|---|---|---|---|---|
| 1 | | | | Arjun / Kavya |

## Checklist
- [ ] architecture/module boundaries respected
- [ ] authZ enforced server-side (scope-aware)
- [ ] public serializers whitelist-only
- [ ] transactions/idempotency correct on write paths
- [ ] migrations safe (expand/contract, reversible)
- [ ] API compatibility maintained
- [ ] no secrets/PII exposure
- [ ] coverage adequate vs risk
- [ ] traceability updated
- [ ] cost impact assessed

## Notes for release
<user-facing impact, flags, rollback notes>
