# Rollback Plan — <release>

- **Release:** <version> | **Author:** Vikram | **Date:** <YYYY-MM-DD>

## Trigger conditions
<what failure states invoke rollback>

## Rollback steps
1. <revert deployment to artifact/image/SHA>
2. <migration state — contract step needed? data backfill?>
3. <verification>

## Data implications
- Writes made under the new release: <compatible with old code? reconciliation?>
- Append-only log safety: deliveries written during bad release remain
  valid data — never delete to "fix".

## Communication
<who to inform — organizer/announcement post if user-visible>

## Verification
<smoke steps proving rollback healthy>
