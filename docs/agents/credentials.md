# Credentials

The GitHub Actions secrets that can expire or need rotating. Check here first when a workflow fails on auth. Record names and dates only, never a value.

| Secret                                       | Issued at                                                                                                                  | Expires                               | What it's for                                                               |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------- |
| `FACTORY_PAT`                                | [GitHub, fine-grained tokens](https://github.com/settings/personal-access-tokens), as "Open Caddie Software Factory Token" | 2027-04-21                            | The factory's workflows push, open PRs and comment as the maintainer        |
| `BOARD_PAT`                                  | [GitHub, classic tokens](https://github.com/settings/tokens)                                                               | none set                              | Board sync writes the Kanban board. Classic, `project` scope only           |
| `CLAUDE_CODE_OAUTH_TOKEN`                    | `claude setup-token` on the maintainer's machine                                                                           | 2027-11-16 (a year after it was made) | Remote Agent Runs use the maintainer's Claude Code subscription             |
| `VERCEL_TOKEN`                               | [Vercel, account tokens](https://vercel.com/account/settings/tokens)                                                       | 2027-12-15                            | The preview workflow creates deployments (#620)                             |
| `NEON_API_KEY`                               | [Neon, API keys](https://console.neon.tech/app/settings/api-keys)                                                          | never                                 | Creates and deletes Neon branches                                           |
| `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` | Langfuse, project settings, API keys                                                                                       | never                                 | Remote Agent Runs send their traces                                         |
| `PROD_READONLY_DATABASE_URL`                 | Neon, the read-only role on the production branch                                                                          | never                                 | Copies Bug Report snapshots, and `db:copy-prod` on the maintainer's machine |

For the workflows that use one, and the permissions it needs: `git grep <SECRET> -- .github`.

The key that decrypts Remote Agent Runs is separate: [KEY.md](../../.agents/skills/retro-remote-afk/KEY.md).

## Replacing one

Only the maintainer can do this.

1. Issue a new one at the place above, with the same scope.
2. `gh secret set <SECRET>`, then paste the value at the prompt, so it stays out of shell history.
3. Re-run a workflow that uses it, then revoke the old one.
4. Update the date here.
