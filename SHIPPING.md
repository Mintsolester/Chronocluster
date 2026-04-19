# Shipping ChronoCluster Live to the Chrome Web Store

End-to-end checklist for packaging and publishing the MV3 build.

## 1. One-time setup

1. **Developer account** — register at [chrome.google.com/webstore/devconsole](https://chrome.google.com/webstore/devconsole) and pay the one-time **$5 USD** registration fee.
2. **Verify your publisher email** — the Dev Console will prompt you; required before first submit.
3. **(Optional) Group publisher** — create one if shipping under a company/brand name.

## 2. Pre-flight code checks

Run from `omnibranch/`:

```bash
npm ci
npm run typecheck
npm run build
```

The build emits `dist/`. Sanity-check it:

- `dist/manifest.json` exists, `"manifest_version": 3`
- `dist/service-worker-loader.js` and `dist/index.html` present
- Icons referenced in the manifest exist under `dist/icons/`
- Load `dist/` as **unpacked** in `chrome://extensions` (Developer mode ON) and smoke-test: open a few tabs, click the action icon, verify nodes + edges + drag + zoom work.

## 3. Bump the version

Edit `omnibranch/manifest.json` (or `package.json` if you wire it through) and bump `"version"` using dotted integers, e.g. `1.0.0 → 1.0.1`. Chrome rejects re-uploads of the same version string.

```bash
git commit -am "Release v1.0.1"
git tag v1.0.1
```

## 4. Produce the upload zip

Chrome Web Store accepts a zip of the **contents** of `dist/` (not a zip *containing* the `dist` folder).

```bash
cd omnibranch/dist
# macOS / Linux
zip -r ../chronocluster-v1.0.1.zip .
# Windows PowerShell
Compress-Archive -Path * -DestinationPath ..\chronocluster-v1.0.1.zip
```

Max size: **2 GB**. Ours is well under.

## 5. Store listing assets

Prepare these before opening the Dev Console — you cannot save the listing without them:

| Asset | Spec | Notes |
|---|---|---|
| Icon (in manifest) | 128×128 PNG | already in `public/icons/` |
| Small promo tile | 440×280 PNG/JPG | required |
| Screenshots | 1280×800 **or** 640×400 PNG/JPG | 1–5 images, at least one required |
| Large promo tile *(optional)* | 920×680 | improves discoverability |
| Marquee tile *(optional)* | 1400×560 | for featured placement |

Also draft:

- **Short description** (≤132 chars)
- **Detailed description** (plain text, markdown not rendered)
- **Category** — `Productivity` fits best
- **Language** — primary listing locale

## 6. Privacy disclosures (required for MV3)

Under *Privacy practices* in the Dev Console:

- **Single purpose**: "Visualize the user's tab and navigation history as a live force-directed graph."
- **Permission justifications** — write one sentence per permission declared in `manifest.json`:
  - `tabs` — observe tab creation/close/update to build nodes.
  - `webNavigation` — resolve parent/child relationships between navigations.
  - `storage` — persist the session tab→node map in `chrome.storage.session`.
  - `<all_urls>` host permission (if present) — read tab URLs/titles for display.
- **Data usage certification** — ChronoCluster stores all data **locally in IndexedDB**; nothing leaves the device. Declare: no data collected, no data sold, no remote code.
- **Privacy policy URL** — required whenever you declare any permission. Host a short page (GitHub Pages works) stating the "local-only, no telemetry" policy and link it here.

## 7. Submit

1. Dev Console → **Items** → **New item** → upload the zip.
2. Fill out the listing (section 5) and privacy practices (section 6).
3. Choose **Visibility**: `Public` / `Unlisted` / `Private` (group-scoped).
4. Choose **Distribution regions**: default is all regions.
5. Click **Submit for review**.

Review typically takes **a few hours to a few business days**. Heavier permissions (`<all_urls>`, `webNavigation`) often trigger manual review — expect longer on first submit.

## 8. After approval

- Users install from your listing URL: `https://chrome.google.com/webstore/detail/<item-id>`.
- Updates: bump the version, rebuild, zip, upload a new package under the same item. Chrome auto-pushes to installed users within a few hours.
- Monitor the Dev Console for policy warnings and user reviews.

## 9. Automated releases (optional)

The repo already ships a workflow at `.github/workflows/submit.yml` using [`PlasmoHQ/bpp`](https://github.com/PlasmoHQ/bpp). To enable:

1. In the Dev Console → **Account** → create OAuth credentials (client ID, client secret, refresh token). Follow [Plasmo BPP setup](https://docs.plasmo.com/framework/workflows/submit).
2. Add these GitHub repo secrets:
   - `CHROME_EXT_ID`
   - `CHROME_CLIENT_ID`
   - `CHROME_CLIENT_SECRET`
   - `CHROME_REFRESH_TOKEN`
3. Trigger the workflow manually (`workflow_dispatch`) or on a release tag. It runs `npm run build`, zips `dist/`, and uploads via the Chrome Web Store API.

## Common rejection reasons

- **Minified sources only** — include readable source or a build pipeline. Our Vite build output is unminified-enough; if rejected, submit the `src/` tree as a reviewer note or a `source.zip`.
- **Undisclosed remote code** — we have none. Do not add `<script src="https://...">` tags or dynamic `eval`.
- **Broad host permissions without justification** — be explicit in the "permission justifications" form.
- **Missing privacy policy** — required the moment any permission is declared.
- **Manifest/zip mismatch** — make sure the zip contains `manifest.json` at its root, not nested inside a folder.
