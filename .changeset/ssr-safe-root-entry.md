---
'@pie-qti/player-elements': patch
'@pie-qti/item-player': patch
'@pie-qti/default-components': patch
---

The `@pie-qti/player-elements` root entry no longer exports the `QtiItemPlayerElement` constructor or `defineQtiItemPlayerElement`; it keeps the `QtiItemPlayerElement` type. Import both from `@pie-qti/player-elements/elements` in browser-only code. The root loads no Svelte, which keeps it importable during SSR now that compiled Svelte components set up the DOM when their module loads. `@pie-qti/item-player/element-class` is browser-only and extends `HTMLElement` directly. The bundled Svelte runtime moves to 5.60.
