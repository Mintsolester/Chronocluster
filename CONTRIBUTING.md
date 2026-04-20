# Contributing to ChronoCluster Live

Thanks for your interest — PRs are welcome.

For anything larger than a typo or obvious bugfix, please **open an issue first** so we can align on direction before you spend time writing code.

## Dev setup

Requires Node.js 20+ and a Chromium-based browser.

```bash
git clone https://github.com/Mintsolester/Chronocluster.git
cd Chronocluster
npm ci
npm run dev     # Vite + HMR, emits into dist/
```

Load `dist/` as an unpacked extension in `chrome://extensions` (Developer mode on). CRXJS hot-reloads the constellation page on source edits; the service worker reloads when you hit **Update** on the extension card.

For a clean production build:

```bash
npm run build
```

## Project structure

Three execution contexts — **do not cross the boundaries**:

| Context | File | Allowed | Forbidden |
|---|---|---|---|
| Service worker | `src/background.ts` | `chrome.*`, Dexie writes | DOM, Pixi, Worker |
| Full-tab page | `src/App.tsx`, `src/main.tsx`, `src/hooks/*` | DOM, Pixi, spawns physics worker, Dexie reads | `chrome.tabs.*` writes |
| Physics worker | `src/worker.ts` | `d3-force`, transferable buffers | DOM, Dexie, `chrome.*` |

Full architecture reference lives in [MANUAL.md](./MANUAL.md) Part 6.

## Before opening a PR

- [ ] `npm run typecheck` passes.
- [ ] `npm run build` succeeds.
- [ ] You've smoke-tested the extension in `chrome://extensions` (see MANUAL.md Part 3 for the functional checklist).
- [ ] New permissions in `manifest.json` come with a one-line justification in the PR description.
- [ ] No `console.log` noise left behind.
- [ ] No new runtime dependencies without a good reason — this is a small extension, bundle size matters.

## Coding conventions

- TypeScript, strict mode (already enabled in `tsconfig.json`).
- Prettier for formatting; run your editor's format-on-save.
- Prefer the `~/*` → `src/*` path alias for cross-directory imports.
- Keep pure logic (graph mutations, gravity math, LOD decisions) in `src/lib/*` so it stays easy to reason about and testable later.
- No `host_permissions`, no content scripts, no remote code. If your PR needs any of these, discuss in an issue first.

## Reporting bugs

Use the **Bug report** issue template. Include:

- Chrome version and OS
- Exact steps to reproduce
- What you expected vs what actually happened
- Anything from the service-worker DevTools console or the constellation-tab console

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).
