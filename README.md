# Flagoo

Flagoo is a flag-guessing game. Peek at the covered flag, then guess the country. Each round starts with 1,000 points. The first peek is free. Later peeks deduct 10% of the current score and wrong guesses deduct 20%, rounding after each action. Guesses are unlimited until you find the flag or give up. Undo reverses the most recent peek, including its score deduction. Wrong guesses still count.

## Run locally

```sh
bun install
bun run dev
```

## Build and test

```sh
bun run build
bun run lint
bunx playwright install chromium
bun run test
```

Set `FLAGOO_BROWSER_CHANNEL=msedge` to run the tests with an installed Microsoft Edge browser. The tests serve the production build under a subdirectory and cover gameplay, flag loading, and responsive touch interaction.

Deploy the contents of `dist/` to a static host. The build uses relative URLs and ships the flags and fonts locally.

## Flags

The pool contains the 193 UN member states, both UN observer states, and 28 additional ISO 3166-1 entries with distinguishable flags. Flag SVGs come from [Accurate Country Flags](https://github.com/hampusborgos/country-flags).
