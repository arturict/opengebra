# Contributing to OpenGebra

Thanks for helping. Bug reports, documentation, translations and code are all welcome. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## Find something to do

Issues labelled [`good first issue`](https://github.com/arturict/opengebra/labels/good%20first%20issue) describe the goal and the files to start in. Leave a comment before you begin, so two people do not do the same work. For larger ideas without an issue, open one first.

## Set up

You need Node.js 22.12 or newer.

```bash
git clone https://github.com/<your-name>/opengebra.git
cd opengebra
npm install
npm run dev
```

## Make the change

1. Create a branch, for example `feat/polar-plots`.
2. Keep the pull request to one topic.
3. Add tests for parser, evaluator, view maths and share link changes. They live next to the code as `*.test.ts`.
4. Run the checks that CI runs:

   ```bash
   npm run lint && npm run typecheck && npm test && npm run build
   ```

5. Use [Conventional Commits](https://www.conventionalcommits.org/), such as `feat(math): add polygon` or `fix(ui): keep focus after delete`.

## Things to know

- **The entry text is the state.** Dragging a point or a slider rewrites its text (`src/math/rewrite.ts`). That is why share links only need the texts.
- **Never execute strings.** No `eval()`, no `new Function()`, and no `innerHTML` with user input. Links come from strangers.
- **Errors are for people.** Throw a `MathError` with a message that says what to write instead.
- **Old links must keep working.** If the format in `src/state/share.ts` has to change, add a new version and keep reading the old one.
- **Few dependencies.** Please ask in an issue before adding one.

### Adding a function

Numeric functions such as `sinh` are one line in `src/math/builtins.ts`. For a new kind of object, such as a polygon:

1. Add its name to `GEOMETRY_FUNCTIONS` in `src/math/builtins.ts`.
2. Add the object type and evaluate it in `src/math/evaluate.ts`.
3. Draw it in `src/view/render.ts` and describe it in `src/ui/panel.ts`.
4. Document it in the help dialog in `index.html` and in the README.

Your contribution is published under the [MIT License](LICENSE).
