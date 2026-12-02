---
'@pie-qti/player-elements': patch
'@pie-qti/item-player': patch
'@pie-qti/default-components': patch
---

Breaking: the `@pie-qti/player-elements` root entry no longer exports the `QtiItemPlayerElement` constructor or `defineQtiItemPlayerElement`. Import both from `@pie-qti/player-elements/elements` in browser-only code. The root keeps `QtiItemPlayerElement` as a type, so a root import of it becomes `import type { QtiItemPlayerElement } from '@pie-qti/player-elements'`.

The entries that bundle compiled Svelte components need a DOM when imported, because Svelte 5.59 and later components set up the DOM when their module loads: `@pie-qti/player-elements/elements`, `/register` and `/register-players`, `@pie-qti/item-player/element` and `/element-class`, and `@pie-qti/default-components/plugins`. Import them from browser-only code, or with a dynamic import on the client. `@pie-qti/item-player/element-class` now extends `HTMLElement` directly instead of falling back to a placeholder base class when no DOM is present. The `@pie-qti/player-elements` root loads no Svelte and stays importable during SSR. The bundled Svelte runtime moves to 5.60.
