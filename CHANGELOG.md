# Changelog

All notable changes to ChronoCluster Live are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] — 2026-04-20

### Added

- Live force-directed graph of browser tabs and their parent/child relationships, powered by `d3-force` in a dedicated Web Worker.
- Pixi.js v8 WebGL renderer with pan, zoom, and drag-to-fling node interaction.
- Domain gravity: each unique domain is placed on a deterministic golden-angle spiral so clusters stay stable across sessions.
- Level-of-detail mode that kicks in past 2000 nodes (labels hidden, radii shrink).
- Persistence to IndexedDB via Dexie; positions flushed every 5 seconds for warm-start reloads.
- Export / Import JSON snapshots.
- Clear-all command with confirmation, resetting both IndexedDB and `chrome.storage.session`.
- Manifest V3 service worker that observes `chrome.tabs` and `chrome.webNavigation` events and writes upserts to Dexie.
- CI workflow running `typecheck` and `build` on every push and pull request.
- Privacy policy, MIT license, and contributor documentation.

[Unreleased]: https://github.com/Mintsolester/Chronocluster/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Mintsolester/Chronocluster/releases/tag/v0.1.0
