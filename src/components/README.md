# Components

One question places a component: **does it know Open Caddie?** It does when its name, props, text or imports mean something only in this app: a [GLOSSARY.md](../../GLOSSARY.md) noun, a [module](../modules/README.md), a Server Action, our sign-in backdrop.

- **Yes:** `features/<subject>`, whether it only draws its props or holds state. `tournament-card.tsx` and `join-tournament-button.tsx` sit together in `features/tournaments`.
- **No:** `generic`. It would fit any app as it is.

A hard-coded app route (`/api/upload`) or a golf-specific icon counts as knowing Open Caddie too. A `generic` component that needs one takes it as a prop, as `image-upload-field.tsx` takes its upload URL and limits and `media-card.tsx` its fallback icon.

A component imports only from its own folder or one below it:

```
src/app       ← routes and their _components
  layout      ← the app shell: the sidebar, header and page frame around every page
  features    ← everything that knows Open Caddie, one folder per subject
  generic     ← our own building blocks that would fit any app
  ui, icons   ← shadcn primitives as generated; hand-drawn icons
```

**The subject** is what the component shows or does, not the page it is on: `winner-card.tsx` shows a Player beside a result, so it lives in `features/players`. A component two subjects need goes to the noun they share: Tournaments and Matches are both Events, so `event-card.tsx` lives in `features/events`. Subjects may import each other, but never in a circle.

`features` and `layout` may also import a route's `actions.ts` and `schema.ts`, since Server Actions live with their route ([CODING_STANDARDS.md](../../CODING_STANDARDS.md)). Pure logic about the domain belongs in a module; logic typed by a route's form values stays beside its component.

## Route or `src/components`?

Count the **sections** that use the component. A section is the first folder under `src/app/(app)` or `src/app` (`clubs`, `rounds`, `login`), with everything nested in it. The files directly in `src/app/(app)`, the home page and its layout, are a section too, and so are the files directly in `src/app`, the root layout among them.

- **One section:** the `_components` folder of the deepest route folder that holds every user. `players/new` and `players/[id]` share `players/_components/platform-admin-field.tsx`.
- **Two or more:** `src/components`, placed by the question above. The home page and the Tournament page both show `join-tournament-button.tsx`, so it lives in `features/tournaments`, though its action stays in `tournaments/actions.ts`.

When a second section needs a route's component, move it, with the files only it uses, in the same change. When a component drops to one section, move it back.

Three cases count differently:

- Files in a subject folder that are used together count as a whole: they stay together, even when one section imports each.
- A piece that only other `src/components` files import stays with them (`features/courses/hero-frame.tsx`).
- The app shell stays in `layout`, though only one `layout.tsx` renders it. A component a `layout.tsx` renders that shows nothing is not shell: it goes in the `_components` beside that layout (`hydration-marker.tsx`).

`pnpm lint:boundaries` enforces the import direction and the section rule (`.dependency-cruiser.cjs`), and that subjects form no circle (`.dependency-cruiser.features.cjs`, a separate config because a folder rule can't ignore circles that run through a route). It can't see a component in `src/components` that only one section uses: check that yourself when you add or remove an import.
