# @pie-qti/transform-core

## 1.0.0-beta.7

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/logger@1.0.0-beta.7
  - @pie-qti/qti-common@1.0.0-beta.7
  - @pie-qti/transform-types@1.0.0-beta.7

## 1.0.0-beta.6

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/logger@1.0.0-beta.6
  - @pie-qti/qti-common@1.0.0-beta.6
  - @pie-qti/transform-types@1.0.0-beta.6

## 1.0.0-beta.5

### Major Changes

- 684738a: Breaking: removed the dead utilities module — a 360-line public API whose only consumers were its own tests and docs. Deleted `src/utils/errors.ts` and `src/utils/validator.ts` with everything they exported from the package root:
  
  - Error helpers: `createError`, `CreateErrorOptions`, `createValidationError`, `createConfigurationError`, `createInternalError`, `createExternalError`, `shouldRetry`, `shouldShowToUser`, `shouldNotifyOps`, `getSuggestedAction`, `wrapError`, `formatError`, `isValidationError`, `isConfigurationError`, `isInternalError`, `isExternalError`. Error handling goes through `TransformError`/`ErrorCategory` from `@pie-qti/transform-types` directly, as it already did everywhere in-repo.
  - PIE item validation: `PieItemValidator`, `validatePieItemStructure`, `DetailedValidationResult`, `ValidationError`. The class had no caller outside its own tests (and the engine's activities construct their own errors), so the validation surface validated nothing real.
  
  Also removed with them: the `VALIDATION.md` doc (it documented only the deleted validator plus a `--validate` CLI flag that does not exist), the Validation section in the package README, and the now-unused `@pie-qti/element-schemas` and `ajv` dependencies. Transform behavior is unchanged.

### Patch Changes

- 90bf9ab: Correct published dependency graphs: runtime imports no longer hide in `devDependencies`, and test-only packages no longer ride along as production dependencies. `@pie-qti/player-elements` now declares `@pie-qti/qti-common` and `@pie-qti/default-components` (both imported at runtime from its entry points) in `dependencies`; `@pie-qti/pci-runner` likewise declares `@pie-qti/item-player`. `@pie-qti/core` moves `@pie-qti/test-utils` and `@pie-qti/to-pie` moves `@pie-qti/transform-core` to dev dependencies (tests only), and `@pie-qti/pie-to-qti2` drops `@pie-qti/transform-core` entirely (only a type import remained, now satisfied by `@pie-qti/transform-types`). Installing these packages no longer pulls unnecessary extras, and bundlers without hoisting-dependent resolution keep working. The `check:deps` script now flags runtime value imports of workspace packages that are not declared in `dependencies`/`peerDependencies` of publishable packages.
- e2e2b78: Format detection no longer misreads QTI 3.0 items as QTI 2.2. `DetectFormatActivity` checked for camelCase `<assessmentItem`/`<assessmentTest` markup before the QTI 3.0 namespace, and QTI 3.0 items also contain that vocabulary, so a live QTI 3.0 item flowing through the transform workflow was dispatched to QTI 2.2 plugins. The activity now delegates to the canonical `detectQtiVersion` (`@pie-qti/qti-common` `version-detection`, a new workspace dependency of `@pie-qti/transform-core`), which decides by namespace first: the QTI 3.0 namespace detects as `qti30`, camelCase roots with a QTI 2.x namespace or none detect as `qti22` (so unversioned QTI 2.0/2.1 markup now maps to `qti22` too instead of failing), and content that names no QTI version still throws.
- 88f849c: The transformation packages join the 1.0 beta line: every publishable `@pie-qti/*` package now releases at one version, so these move from `0.2.x` to `1.0.0-beta.5` and publish under the `beta` dist-tag with the players. Hosts that pin them exactly need the new version; a `^0.2` range does not pick it up.
- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- 684738a: One dynamic module loader instead of two byte-identical copies: `loadPlugin` (`config/plugin-loader.ts`) and the vendor registry's private `loadVendorModule` (`config/vendor-registry.ts`) both implemented the same dynamic-import / export-lookup / instantiate / rewrap sequence and now delegate to a shared `loadConfiguredModule(config, kind)` in `config/module-loader.ts` (internal — not added to the public surface). The two entry points keep their exact error messages ("Failed to load plugin from …" / "Failed to load vendor extension from …"), and `registerExtensions`' five copy-pasted registration blocks (detectors, transformers, asset resolvers, CSS class extractors, metadata extractors) collapse into a per-kind loop that preserves the registration order, the skip-if-hook-missing behavior and the warn text verbatim. No behavior change; the config and plugin-loader suites pass untouched.
- 9ec0f69: Close the remaining `any`-typed public seams (type-only changes, no runtime behavior change):
  
  - `@pie-qti/item-player`: the player config's `i18nProvider` and `getI18nProvider()` are now typed as `I18nProvider` instead of `any`, so consumers get real checking on the provider contract.
  - `@pie-qti/assessment-player`: `AssessmentRubricBlock.view` models QTI's `view` attribute as `string[]` (it is an arbitrary token list; role semantics live in the toolkit/section-player filtering layer). This removes the `as any[]` casts at both parse sites.
  - `@pie-qti/core`: vendor-extension plugin hooks (`registerVendorDetector`, `registerVendorTransformer`, `registerAssetResolver`, `registerCssClassExtractor`, `registerMetadataExtractor`) take `unknown` instead of `any` — the registry is generic plumbing and can no longer silently widen host plugin objects; the five `as any` call-site casts are gone.
- Updated dependencies [310b975]
- Updated dependencies [af63915]
- Updated dependencies [30bc3bf]
- Updated dependencies [99341e5]
- Updated dependencies [1f1d8f0]
- Updated dependencies [88f849c]
- Updated dependencies [fe86d42]
- Updated dependencies [93df941]
- Updated dependencies
- Updated dependencies [684738a]
  - @pie-qti/qti-common@1.0.0-beta.5
  - @pie-qti/transform-types@1.0.0-beta.5
  - @pie-qti/logger@1.0.0-beta.5

## 0.2.1

### Patch Changes

- 15ef671: Align declared dependencies with what shipped code actually imports, enforced by a new `check:dist-dependencies` gate (added to `verify:publish:quick` and `lint:all`):
  
  - `@pie-qti/player-elements` now declares `@pie-qti/default-components`, `@pie-qti/i18n`, and `@pie-qti/section-player` as real dependencies: shipped declarations import their types, so consumer typechecks no longer depend on hoisted installs.
  - `@pie-qti/transform-core` no longer installs `@pie-qti/test-utils` (and transitively `@pie-qti/storage`) at runtime; the same cleanup moves build-only `@pie-qti/transform-core` out of `@pie-qti/to-pie` / `@pie-qti/pie-to-qti2` runtime dependencies, drops unused `@tiptap/*` runtime entries from `@pie-qti/default-components` (bundled into its bundle, now devDependencies), and removes never-imported dependencies from `@pie-qti/assessment-player`, `@pie-qti/assessment-toolkit`, `@pie-qti/test-utils`, and `@pie-qti/section-player` (the two `@pie-players` packages that were only ever resolved transitively).
- 29210b4: Type the extension seams that were previously `any`:
  
  - `@pie-qti/transform-types` now owns the vendor extension contracts (`VendorDetector`, `VendorTransformer`, `AssetResolver`, `CssClassExtractor`, `MetadataExtractor`, `VendorInfo`, `VendorClasses`, `CustomAttributes`, `VendorExtensionHooks`), so config-driven vendor modules are type-checked at the transform-core registry boundary instead of being cast through `any`. `@pie-qti/to-pie` re-exports the same names from its historical import path. `TransformContext.storage` is now typed as `StorageBackend` (the interface already lived in transform-types). `@pie-qti/transform-core` no longer re-exports its orchestration-internal `VendorInfo` variant, which was ambiguous next to the canonical contract.
  - `@pie-qti/item-player`'s definition config extension points are now typed: `elementNameMapper`/`attributeNameMapper` (`@pie-qti/qti-common` mapper types), `componentRegistry`/`extractionRegistry` (the publicly exported registry classes), and `i18nProvider` (`@pie-qti/i18n`). Code that passed arbitrary objects to these options will now fail typecheck; pass the documented types instead.
- Updated dependencies [29210b4]
  - @pie-qti/transform-types@0.2.1
  - @pie-qti/logger@1.0.0-beta.4
  - @pie-qti/element-schemas@1.0.0-beta.4

## 0.2.0

### Patch Changes

- Updated dependencies [c408053]
  - @pie-qti/transform-types@0.2.0
  - @pie-qti/test-utils@1.0.0-beta.3
  - @pie-qti/logger@1.0.0-beta.3
  - @pie-qti/element-schemas@1.0.0-beta.3

## 0.1.31

### Patch Changes

- @pie-qti/logger@1.0.0-beta.2
  - @pie-qti/element-schemas@1.0.0-beta.2
  - @pie-qti/test-utils@1.0.0-beta.2
  - @pie-qti/transform-types@0.1.31

## 0.1.30

### Patch Changes

- @pie-qti/logger@1.0.0-beta.1
  - @pie-qti/element-schemas@1.0.0-beta.1
  - @pie-qti/test-utils@1.0.0-beta.1
  - @pie-qti/transform-types@0.1.30

## 0.1.29

### Patch Changes

- @pie-qti/logger@1.0.0-beta.0
  - @pie-qti/element-schemas@1.0.0-beta.0
  - @pie-qti/test-utils@1.0.0-beta.0
  - @pie-qti/transform-types@0.1.29

## 0.1.28

### Patch Changes

- @pie-qti/logger@0.1.28
  - @pie-qti/element-schemas@0.1.28
  - @pie-qti/transform-types@0.1.28

## 0.1.27

### Patch Changes

- @pie-qti/logger@0.1.27
  - @pie-qti/element-schemas@0.1.27
  - @pie-qti/transform-types@0.1.27

## 0.1.26

### Patch Changes

- Updated dependencies [ff00d31]
  - @pie-qti/transform-types@0.1.26
  - @pie-qti/logger@0.1.26
  - @pie-qti/element-schemas@0.1.26

## 0.1.25

### Patch Changes

- @pie-qti/logger@0.1.25
  - @pie-qti/element-schemas@0.1.25
  - @pie-qti/transform-types@0.1.25

## 0.1.24

### Patch Changes

- @pie-qti/logger@0.1.24
  - @pie-qti/element-schemas@0.1.24
  - @pie-qti/transform-types@0.1.24

## 0.1.23

### Patch Changes

- @pie-qti/logger@0.1.23
  - @pie-qti/element-schemas@0.1.23
  - @pie-qti/transform-types@0.1.23

## 0.1.22

### Patch Changes

- @pie-qti/element-schemas@0.1.22
- @pie-qti/logger@0.1.22
- @pie-qti/transform-types@0.1.22

## 0.1.21

### Patch Changes

- @pie-qti/element-schemas@0.1.21
- @pie-qti/logger@0.1.21
- @pie-qti/transform-types@0.1.21

## 0.1.20

### Patch Changes

- @pie-qti/element-schemas@0.1.20
- @pie-qti/logger@0.1.20
- @pie-qti/transform-types@0.1.20

## 0.1.19

### Patch Changes

- @pie-qti/element-schemas@0.1.19
- @pie-qti/logger@0.1.19
- @pie-qti/transform-types@0.1.19

## 0.1.18

### Patch Changes

- @pie-qti/element-schemas@0.1.18
- @pie-qti/logger@0.1.18
- @pie-qti/transform-types@0.1.18

## 0.1.17

### Patch Changes

- 76311bb: Update the third-party runtime dependencies that ship to consumers.

  **`node-html-parser` moves from `^6.1.13`/`^7.0.x` to `^9.0.1`.** This affects
  `transform-core`, `to-pie`, `item-player`, `test-utils`, `demo-vendor-extensions`,
  `assessment-player`, `ims-cp-core`, `pie-to-qti2` and `transform-cli`.

  Worth knowing if you resolve `node-html-parser` yourself: five of those packages name it in
  their published type declarations rather than wrapping it — `transform-core`, `to-pie`,
  `item-player`, `test-utils` and `demo-vendor-extensions` all emit
  `import type { HTMLElement } from 'node-html-parser'` into their `.d.ts`, so the parser's
  own types are part of their public surface and this jump crosses three majors.

  If you exchange parsed elements with those packages, move to `9.x`. Pinning an older major
  leaves two copies of `HTMLElement` in the type graph, and structurally incompatible ones
  will not assign to each other. Consumers that only pass QTI strings in and take converted
  output back out are unaffected.

  **`katex` moves from `^0.16.27` to `^0.18.1`** in `typeset-katex`, **`mathlive` from
  `^0.108.2` to `^0.110.0`** in `item-player` and `default-components`, and
  **`@tiptap/core` from `^3.15.3` to `^3.29.2`** in `default-components`. None of these
  appear in published declarations. Applications that load their own copy of KaTeX or
  MathLive alongside ours should still check the pairing, since both ship stylesheets and
  fonts.

  All publishable packages release as one fixed-version set, so the whole set moves together.

- Updated dependencies [9b1e118]
  - @pie-qti/transform-types@0.1.17
  - @pie-qti/element-schemas@0.1.17
  - @pie-qti/logger@0.1.17

## 0.1.16

### Patch Changes

- 5a4e39a: Normalize `repository.url` to the `git+https://` form.

  npm was rewriting this field at publish time and warning about it:

  ```
  npm warn publish "repository.url" was normalized to "git+https://github.com/pie-framework/pie-qti.git"
  ```

  Beyond silencing that warning, npm requires `repository.url` to match the GitHub
  repository exactly when generating provenance attestations, so this is a prerequisite
  for moving publishing to trusted publishing (OIDC). No runtime or API change.

- Updated dependencies [5a4e39a]
  - @pie-qti/element-schemas@0.1.16
  - @pie-qti/logger@0.1.16
  - @pie-qti/transform-types@0.1.16

## 0.1.15

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.15
  - @pie-qti/logger@0.1.15
  - @pie-qti/transform-types@0.1.15

## 0.1.14

### Patch Changes

- @pie-qti/element-schemas@0.1.14
- @pie-qti/logger@0.1.14
- @pie-qti/transform-types@0.1.14

## 0.1.13

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.13
  - @pie-qti/logger@0.1.13
  - @pie-qti/transform-types@0.1.13

## 0.1.12

### Patch Changes

- @pie-qti/element-schemas@0.1.12
- @pie-qti/logger@0.1.12
- @pie-qti/transform-types@0.1.12

## 0.1.11

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.11
  - @pie-qti/logger@0.1.11
  - @pie-qti/transform-types@0.1.11

## 0.1.10

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.10
  - @pie-qti/logger@0.1.10
  - @pie-qti/transform-types@0.1.10

## 0.1.9

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.9
  - @pie-qti/logger@0.1.9
  - @pie-qti/transform-types@0.1.9

## 0.1.8

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.8
  - @pie-qti/logger@0.1.8
  - @pie-qti/transform-types@0.1.8

## 0.1.7

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.7
  - @pie-qti/logger@0.1.7
  - @pie-qti/transform-types@0.1.7

## 0.1.6

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.6
  - @pie-qti/logger@0.1.6
  - @pie-qti/transform-types@0.1.6

## 0.1.5

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.5
  - @pie-qti/logger@0.1.5
  - @pie-qti/transform-types@0.1.5

## 0.1.4

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.4
  - @pie-qti/logger@0.1.4
  - @pie-qti/transform-types@0.1.4

## 0.1.3

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.3
  - @pie-qti/logger@0.1.3
  - @pie-qti/transform-types@0.1.3

## 0.1.2

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/element-schemas@0.1.2
  - @pie-qti/logger@0.1.2
  - @pie-qti/transform-types@0.1.2

## 0.1.1

### Patch Changes

- 2243643: Publish the initial public release of all publishable PIE-QTI packages.
- Updated dependencies [2243643]
  - @pie-qti/element-schemas@0.1.1
  - @pie-qti/transform-types@0.1.1
