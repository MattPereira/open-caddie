---
status: accepted
date: 2026-12-15
---

# Previews deploy from GitHub Actions, production from Vercel's git integration

Vercel Hobby allows 100 deployments a day, and once they're spent, production deploys from `main` fail too. Vercel's git integration deployed every push to every branch, so on 2026-12-14 PRs that changed no app code used up the day. Git deploys are now on for `main` only, and a workflow creates previews through Vercel's API, only for open PRs that change what ships. Vercel still runs the build, so each preview migrates its own Neon branch as before ([ADR 0006](0006-migrations-run-in-vercel-build.md)). The cost is a `VERCEL_TOKEN` in GitHub that expires, and a path list to keep current.

How it works: the headers of `.github/workflows/preview.yml` and `preview-cleanup.yml`.

## Considered Options

- **Vercel's Ignored Build Step.** Rejected: it runs inside a deployment that already exists, so a skipped build still counts toward the cap.
- **`vercel deploy` from a checkout.** Rejected: it uploads the files and needs the branch set by hand as metadata. The API takes a git ref and Vercel clones it, as it does for a push.
- **Actions creates each preview's Neon branch.** Not needed: Neon's integration creates one for an API deployment too. It does so by cancelling a branch's first deployment and starting another, so a PR's first preview costs two.
- **A paid Vercel plan.** Rejected: most of the deployments were previews nobody needed.
