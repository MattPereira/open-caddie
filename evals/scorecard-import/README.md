# Scorecard import eval

Measures how accurately vision models read a printed course scorecard.

1. `pnpm spike:scorecard <image> [--model <id>]` parses one scorecard image (the fixtures are in `images/`) through the Vercel AI Gateway and writes the result to `runs/<model>/`. It needs `VERCEL_OIDC_TOKEN` in `.env.local`, from `pnpm env:pull`. The token expires after about 24 hours, so pull again when the spike fails to authenticate.
2. `pnpm tsx evals/scorecard-import/score.ts` scores each model's newest run per image against the hand-checked files in `expected/`, per card and per model.
