# Coding standards

## Let the code explain itself

Name and extract until the code needs no comment. `local/no-comments` bans
comments in every JS/TS file oxlint lints, except vendored code
(`src/components/ui`, `.agents/skills/impeccable` and
`.agents/skills/setup-ts-deep-modules`), which an upstream update would
overwrite. The rule allows only tool directives (`oxlint-disable*`,
`@vitest-environment`, `@ts-expect-error`) and
`/** @internal <who uses it> */` for knip, whose reason stays. Plain JS keeps
its types: `// @ts-check`, `// @ts-nocheck` and JSDoc blocks holding only type
tags (`@type`, `@typedef`, `@param {T} name`, `@returns {T}`, `@template`,
`@import`) are allowed, but a description beside them is not. A decision's
_why_ goes in the commit message, or an ADR when it is hard to reverse,
surprising, and the result of a real trade-off.

## Actions are thin

A route's `actions.ts` is built with `authedAction` (or `authedFormAction` for
a `useActionState` form), which reads the session and parses input with zod;
`local/no-direct-session-read-in-actions` forbids reading it by hand. It does
request-only work (headers, sign-in email), calls one module write, then
either `redirect`s or returns the result through `refreshIfOk` so the page
shows the write (ADR 0009).

The acting Player comes only from the session, so a route action can't hand a
module write a client-supplied id. The session token outlives a deleted
Player, so a write that must not run for one passes `requireStoredPlayer`.
`authedFormAction` parses the page's bound first argument like any other input
and passes the form's FormData to the handler untouched for the module to
parse.

## "Today" is the Player's date

Date-only rules compare against the Player's local date, read from the
timezone cookie, falling back to UTC. Never call `new Date()` for "today" in a
module; take it as a parameter. A page or action gets it from
`getPlayerToday()` in `@/lib/dates/server`; a test passes a fixed date, or
`startOfTodayIn(timeZone, now)` to stand a Player somewhere in the world.

## Style with the theme you have

Color comes from the shadcn tokens in `src/app/globals.css`, with an opacity
modifier when it needs to be lighter: `bg-primary/10`. Each token is tuned for
light and dark, so one class covers both. Any other color is a decision for a
person: leave it as a finding that names the closest token.

## Build on shadcn primitives

Use the shadcn primitive in `src/components/ui/` directly. When every caller
would add the same behaviour on top of it (a fixed `type`, parsing, an icon),
wrap the primitive once in `src/components/generic/` and have callers use the
wrapper. For example, a field whose form value is a number is
`<NumberInput {...field} />`, which turns a cleared field into `""` and digits
into a number. `src/components/ui/` holds only what `shadcn add` generates, so
the CLI can overwrite it.

## A read may join another module's tables

Which module owns a table is deliberately not a rule. A read may join another
module's tables in SQL: with one database, replacing a join with an extra
query through that module gains nothing and costs a round trip. Writes stay in
the owning module.

## Guard rules catch what a mistake looks like

A lint rule in `lint-rules/` that guards against a mistake catches every
spelling someone could write by accident: the API through an aliased or
namespace import, and sibling APIs that do the same thing (`Pool` beside
`Client`). Its test has a case for each spelling. It needn't chase deliberate
evasion, such as a computed member or a re-export.

## Search params have typed names

Read and write URL search params through `src/lib/search-params`: a page
types its prop with `PageSearchParams` and reads it with `readSearchParam`, a
link or redirect is built with `pathWithSearchParams`, and a client component
uses `useAppSearchParams`. A new param starts as a name in `AppSearchParams`.
Lint bans `useSearchParams` elsewhere, but it can't catch a hand-written
`"?tab=rounds"`. Sign-in's params (`callbackUrl`, `error` and `email` on
`/login`, Better Auth's `token`, `callbackURL` and `errorCallbackURL`) stay
hand-written, since Better Auth sets or reads them.

## Error tests name their error

A test of a refusal or an error asserts the specific error it is named for:
its message, class or Postgres code (`pgCode`), so any other error fails it.
`vitest/require-to-throw-message` bans a bare `toThrow()`. A test of a
script's exit code also asserts the output it expects, since a crash exits
non-zero too.
