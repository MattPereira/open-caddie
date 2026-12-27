# The Remote AFK runs key

Artifacts hold `sessions.tar.gz.age`, age-encrypted to the public key in `.github/actions/upload-remote-afk-run/recipients.txt`. The repository is public, so anyone can download its artifacts, and GitHub masks secrets in logs but not in artifacts.

Decrypting needs [age](https://github.com/FiloSottile/age) and the private key, read from `~/.config/age/remote-afk-runs.txt` or `REMOTE_AFK_RUNS_AGE_KEY`. Only the human holds it; CI holds only the public key, so it can encrypt but never decrypt. An Orca worker on the human's machine can pull; a Remote AFK run cannot.

## Rotating

If the key is lost or leaks, make a new pair and replace `recipients.txt`. Artifacts encrypted to the old key become unreadable, which costs at most 90 days of runs.

```bash
age-keygen -o ~/.config/age/remote-afk-runs.txt
age-keygen -y ~/.config/age/remote-afk-runs.txt > .github/actions/upload-remote-afk-run/recipients.txt
```

The workflows use the action from main, so a change to it or to `recipients.txt` takes effect only once merged.

## The Langfuse read key

A Retro reads traces through the [Langfuse MCP](https://langfuse.com/docs/api-and-data-platform/features/mcp-server), which needs a key that can read. CI's Application key can only write traces, so it won't do. Like the age key, the read key lives only on the human's machine: never in the repository, `.mcp.json` or CI.

1. In Langfuse Cloud (US), open the open-caddie project's **Settings → API Keys** and create a key with the Viewer or Developer role.
2. Add the MCP to your own Claude Code config, not the project's:

   ```bash
   claude mcp add --scope user --transport http langfuse \
     https://us.cloud.langfuse.com/api/public/mcp \
     --header "Authorization: Bearer <secret key, sk-lf-...>"
   ```

3. `pnpm retro:runs` reads the same URL and key from `~/.claude.json`, to weigh each run's context and cost. It looks under the main checkout first (`--scope local`, added there), then under the user.
4. Check it: ask Claude Code for the traces tagged `run:<run-id>/<n>` of a recent Remote AFK run.

If the key leaks, delete it in Langfuse and make another. It can read every trace, so treat it like the age key.
