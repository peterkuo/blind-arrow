# Blind Arrow

Live app: **https://peterkuo.github.io/blind-arrow/** (`v001 · Beta`)

Public directory: https://peterkuo.github.io/webApps/

**Blind Arrow** is a zero-ad, 100% offline table-top compass game for anonymous group pointing. Place one phone flat in the center of the table, pick your table size (3–10) and deck, let everyone swipe blindly from the hub toward a seat, then reveal all arrows at once with automatic directional clustering and an optional Mirror Shield ricochet twist.

## Features

- **3-second setup, zero typing:** Opens straight to a precision compass dial preloaded with 5 seats and a prompt.
- **Anonymous blind swipe:** Drag from the center hub toward anyone around the table. Your trail disappears immediately on lift — short accidental taps are cancelled automatically, with optional tactile haptics and synthesized mechanical detent sound.
- **88 curated zero-embarrassment prompts + custom deck:** Four bilingual (`zh-TW` / `en`) decks (22 prompts each): *Table Gossip*, *Office Banter*, *Round Vibe*, and *Real Talk*, plus *All Mix* and a local-only *Custom* deck.
- **Simultaneous reveal & circular clustering:** Reveals every vector arrow at once and highlights the highest-hit bearing sector (with tie support).
- **Mirror Shield ricochet:** By default, the top cluster has a 30% chance to trigger a brass Mirror Shield that bounces the result 180° to the opposite side (configurable in Help: Off / 15% / 30% / 50% / 100%).
- **Instrument aesthetic:** High-contrast Chart Slate (default for dim restaurant lighting) and Daylight Paper themes, tabular monospace readouts, pure SVG icons, and zero external runtime CDNs.

## Platforms & Install

- Works on modern mobile and desktop browsers (touch and mouse supported via Pointer Events).
- **iPhone / iPad (Safari):** Share → Add to Home Screen → Add.
- **Android (Chrome):** Menu `⋮` → Install or Add to Home screen.
- **Single-file offline HTML:** Open Help (`?`) → *Download offline HTML* (or press `Ctrl+S` / `⌘S`). The downloaded file stays self-contained and never contacts external servers.

## Offline & Privacy

- All prompts, table size, and preferences stay strictly in browser `localStorage` on your device.
- No accounts, no uploads, no ads, and no arrow directions are ever saved or put into URLs.
- **Analytics:** Only when opened online from the official public GitHub Pages URL (`https://peterkuo.github.io/blind-arrow/`), a single privacy-friendly GoatCounter page view is sent using a fixed path and title (`/blind-arrow/`), excluding query parameters, hashes, and gameplay data. Local previews, offline HTML downloads, and archived versions never send analytics.

## Languages

- **Beta status (`v001 · Beta`):** Complete UI and 88-prompt decks in **Traditional Chinese (`zh-TW`)** and **English (`en`)**, plus an **18-language system shell** (`en`, `zh-TW`, `zh-CN`, `ja`, `ko`, `es`, `pt`, `fr`, `de`, `it`, `ru`, `tr`, `ar`, `hi`, `bn`, `id`, `vi`, `th`) with automatic primary-language detection and RTL support.

## Development & Verification

```sh
node tools/icons.mjs            # Regenerate app PNG icons (180/192/512)
node tools/prepare-preview.mjs  # Sync version and rebuild offline.html
node tools/preview.mjs          # Local preview server (add --lan for phone testing)
node --test tools/verify.mjs    # Static, i18n, offline, archive & policy checks
node tools/publish.mjs          # Verify and push main (used by webapp-kit publish-app)
```

## License

MIT License © 2026 TaiOne. See [LICENSE](LICENSE) and [docs/RIGHTS.md](docs/RIGHTS.md).
