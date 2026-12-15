# The Remote Agent Runs key

Artifacts hold `sessions.tar.gz.age`, age-encrypted to the public key in `.github/actions/upload-remote-agent-run/recipients.txt`. The repository is public, so anyone can download its artifacts, and GitHub masks secrets in logs but not in artifacts.

Decrypting needs [age](https://github.com/FiloSottile/age) and the private key, read from `~/.config/age/remote-agent-runs.txt` or `REMOTE_AGENT_RUNS_AGE_KEY`. Only the maintainer holds it; CI holds only the public key, so it can encrypt but never decrypt. A supervised worker on the maintainer's machine can pull; a CI agent cannot.

## Rotating

If the key is lost or leaks, make a new pair and replace `recipients.txt`. Artifacts encrypted to the old key become unreadable, which costs at most 90 days of runs.

```bash
age-keygen -o ~/.config/age/remote-agent-runs.txt
age-keygen -y ~/.config/age/remote-agent-runs.txt > .github/actions/upload-remote-agent-run/recipients.txt
```

The workflows use the action from main, so a change to it or to `recipients.txt` takes effect only once merged.
