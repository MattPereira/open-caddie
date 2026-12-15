# Preview deploys

`preview.yml` deploys a Vercel preview for an open PR, draft or not, whose diff touches its `paths`. Vercel's bot comments the URL on the PR, and its `Vercel` status says whether the build passed. Vercel deploys `main` itself. Why: [ADR 0012](../adr/0012-previews-deploy-from-actions.md).

## Your PR has no preview

- **It touches none of the `paths`.** Expected. To deploy it anyway: `gh workflow run preview.yml --ref <branch>`.
- **It changes a new input to the build**, such as a new root config or top-level folder: add it to `paths` in `preview.yml`.
- **The `Preview — Deploy` run failed with `api-deployments-free-per-day`.** The day's 100 deployments are spent, and production deploys fail too. Wait, and re-run the workflow later.
- **It failed with 401 or 403.** `VERCEL_TOKEN` has expired or lost its scope: see [credentials.md](credentials.md).

A preview is not part of `Merge gate`, so a missing one blocks no merge. For a PR with a migration, it is the only run against a copy of prod data: say in the PR when it didn't happen.

## The first preview shows two deployments

On a branch's first preview, Neon's integration cancels the deployment, creates `preview/<git-branch>` from `production`, and starts another deployment with that branch's `DATABASE_URL`. The cancelled one is not a failure. Later pushes deploy once.

## When the PR closes

`preview-cleanup.yml` deletes `preview/<git-branch>`, and the git branch too if the PR wasn't merged. Reopening the PR after "Restore branch" deploys a fresh preview.
