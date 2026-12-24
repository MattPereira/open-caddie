# Expand/contract: columns

A column rename or type change, in three steps.

| Step | Schema | Code | Safe because |
| --- | --- | --- | --- |
| **Expand** | add the new column, backfill it | writes old + new, reads old | old code ignores the new column |
| **Switch** | backfill again, catching rows written during rollout | reads new, drops old from `schema.ts` | expand's code still works if you roll back |
| **Contract** | drop the old column | — | no live code uses it any more |

Each step lists what it changes; make the change, then continue [Implementing a change](SKILL.md#implementing-a-change) at step 2's `db:generate`. Where each backfill goes follows [rule 3](SKILL.md#rules): expand's goes in expand's migration, and switch's is a custom migration ([rule 4](SKILL.md#rules)).

1. **Expand.** Additive migration: add the new column with a default (or nullable), then, in the same migration after its DDL, backfill it from the old one idempotently (`UPDATE ... SET new = old WHERE new IS DISTINCT FROM old`). `schema.ts` holds both. The code writes both and reads the old one.
2. **Switch.** Re-run the backfill as a new custom migration first: it catches rows the pre-expand code wrote during expand's rollout. Reads move to the new column, and the TypeScript rename of keys and callers lands here. The old column leaves `schema.ts` and the code as the drop row of [Breaking statements](SKILL.md#breaking-statements) says.
3. **Contract.** That row's drop, under its `deploy-safe` reason and `squawk-ignore ban-drop-column`. Remaining transition code (claim fallbacks) goes too.

## Rules

- **Rolling back from switch to expand reads the old column, which switch stopped writing.** Fine for a column written rarely. For one written often, split switch in two: reads move while writes still go to both, then the next PR stops writing the old column and removes it from `schema.ts`.
- **Session fields are schema too.** A signed-in user's cookie cache holds the user fields listed in `src/lib/auth/better-auth.ts`'s `additionalFields`, under their field names, for up to 5 minutes. Expand adds the new field beside the old. Switch reads the new one with a fallback to the old (`session.user.new ?? session.user.old`), covering caches written before switch. Contract removes the old field and the fallback.
