# Components

Every component lives in the folder of what it **knows**, and imports only from its own folder or one below it:

```
src/app       ← routes and their _components
  layout      ← the app shell: the sidebar, header and page frame around every page
  features    ← a slice with state, logic or a Server Action, in a folder named for the capability
  domain      ← one presentational piece per GLOSSARY.md noun, fed by props
  shared      ← building blocks that would fit any app
  ui, icons   ← shadcn primitives as generated; hand-drawn icons
```

`features` and `layout` may also import a route's `actions.ts` and `schema.ts`, since Server Actions live with their route ([CODING_STANDARDS.md](../../CODING_STANDARDS.md)). Lower folders take callbacks as props. Pure logic about the domain belongs in a [module](../modules/README.md); logic typed by a route's form values stays beside its component.

## Route or `src/components`?

Count the **sections** that use the component. A section is the first folder under `src/app/(app)` or `src/app` (`clubs`, `rounds`, `login`), with everything nested in it. The files directly in `src/app/(app)`, the home page and its layout, are a section too, and so are the files directly in `src/app`, the root layout among them.

- **One section:** the `_components` folder of the deepest route folder that holds every user. `clubs/new` and `clubs/[handle]/edit` share `clubs/_components/club-form.tsx`.
- **Two or more:** `src/components`, in the folder above that fits. The home page and the Tournament page both show `join-tournament-button.tsx`, so it lives in `features/tournaments`, though its action stays in `tournaments/actions.ts`.

When a second section needs a route's component, move it, with the files only it uses, in the same change. When a component drops to one section, move it back.

Three cases count differently:

- A `features` slice counts as a whole: files used together stay together, even when one section imports each.
- A piece that only other `src/components` files import stays with them (`domain/hero-frame.tsx`).
- The app shell stays in `layout`, though only one `layout.tsx` renders it. A component a `layout.tsx` renders that shows nothing is not shell: it goes in the `_components` beside that layout (`hydration-marker.tsx`).

`pnpm lint:boundaries` enforces the import direction and the section rule (`.dependency-cruiser.cjs`). It can't see a component in `src/components` that only one section uses: check that yourself when you add or remove an import.
