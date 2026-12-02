---
'@pie-qti/section-player': patch
'@pie-qti/player-elements': patch
'@pie-qti/default-components': patch
'@pie-qti/to-pie': patch
'@pie-qti/pie-to-qti2': patch
---

`@pie-qti/section-player` moves its `@pie-players/*` dependencies from 1.0.0-beta.10 to 1.0.0-beta.11. The answer eliminator's toggle becomes a round icon button styled by the `--pie-button-*` and `--pie-tool-trigger-active-*` tokens; its `button-alignment` option and `--pie-answer-eliminator-toggle-color` are removed, and an eliminated choice is no longer marked `aria-disabled`. An open tool's toolbar button honours `--pie-tool-trigger-active-background`, `-color` and `-border-color`, and the inline calculator trigger reads `--pie-button-border` and `--pie-button-color` ahead of `--pie-border` and `--pie-text`. A host that styles the eliminator toggle or the calculator trigger should check them against the `@pie-players` 1.0.0-beta.11 changelog.

Dependency updates: tiptap 3.35.1, bundled in `@pie-qti/default-components` and `@pie-qti/player-elements`; linkedom 0.18.15, bundled in `@pie-qti/player-elements`; image-size 2.1 in `@pie-qti/to-pie`; xml-formatter 3.7 in `@pie-qti/pie-to-qti2`.
