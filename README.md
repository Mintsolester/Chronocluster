<div align="center">

```
         .    *     .      ·       ✦
   ·   ✦       .  ·    *       .
      .   ○───────○        ·
    *    /         \   ✦      .
   ·   ○           ○─────○     *
         \       /       ·
     ·    ○────○      ✦
          ·       .
```

# ChronoCluster Live

**Your browser history, as a living constellation.** ✦

*A Chrome extension that turns every tab you open into a star, every link you follow into a thread of light, and your whole browsing session into a tiny universe drifting quietly in the corner of your screen.*

</div>

---

## What is this, exactly?

You open a tab. It becomes a node.
You click a link. The new tab is born connected to its parent.
You close a tab. The node gently vanishes.

No bookmarks. No folders. No forgetting. Just a **live, force-directed graph of your own curiosity** — constantly rearranging itself as you browse.

Hover a node, and the threads that bind it to its siblings light up purple. Drag one, and the whole constellation ripples. Zoom out, and watch a thousand tabs cluster by domain like galaxies on a golden spiral.

## Why though?

Because tab bars are a lie. They pretend your browsing is linear — it isn't. You branch, backtrack, detour, rabbit-hole. ChronoCluster just... shows you the actual shape of it.

## Features

-   🌌 **Live graph** — tabs appear, move, and connect in real time, powered by `d3-force` in a web worker so your browsing never stutters
-   🔗 **Edge styles for every intent** — dashed for typed URLs, dotted for form submits, solid for clicks. You'll know at a glance whether you *chose* to be here or stumbled in
-   ➜ **Directional arrows** — every connection points from parent to child, so the story of "how did I end up here" is always legible
-   ✋ **Obsidian-style dragging** — grab any node, fling it around, release it back into the sim
-   🔍 **Fluid zoom & pan** — trackpad pinch, scroll wheel, on-screen buttons, or click-drag the empty void
-   🎨 **Obsidian-dark palette** — off-white stars on charcoal, with a purple accent that shows up only where it matters
-   💾 **100% local** — all data lives in IndexedDB on your machine. No telemetry, no server, no "we value your privacy" banner because there's nothing to value
-   ⚡ **Handles 2000+ nodes** — automatic level-of-detail kicks in when things get galactic

## Quick start

```bash
cd omnibranch
npm ci
npm run build
```

Then in Chrome: `chrome://extensions` → **Developer mode** → **Load unpacked** → point at `omnibranch/dist/`.

Click the ChronoCluster icon in your toolbar. A full tab opens. Start browsing. Watch your constellation bloom. ✨

## Under the hood

Three contexts, strictly separated:

| Context | Lives in | Sees | Touches |
|---|---|---|---|
| 🛰️ **Service worker** | `src/background.ts` | Chrome tab/nav events | IndexedDB |
| 🖼️ **Full-tab page** | `src/App.tsx` + `renderer.ts` | DOM, Pixi.js v8 | IndexedDB (read) |
| ⚙️ **Physics worker** | `src/worker.ts` | `d3-force` simulation | nothing else |

Positions stream from worker → page as transferable `Float32Array` every ~16 ms. Dexie `useLiveQuery` diffs the graph and forwards only deltas. Domain gravity places new clusters on a golden-angle spiral so your favourite sites never land on top of each other.

More detail in [MANUAL.md](MANUAL.md) and [SHIPPING.md](SHIPPING.md).

## Project status

Early but real. The rendering is smooth, the physics feel nice, the edges tell the truth. The manifest declares only what it needs. The Chrome Web Store listing is on deck.

If you want to poke at it: clone, `npm ci`, break something interesting, open a PR. I'll probably notice. ·˚  ✦

---

<div align="center">
<sub>Made while watching too many tabs drift across too many screens.</sub>
</div>
