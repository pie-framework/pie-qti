# @pie-qti/ims-cp-node

## 1.0.0-beta.7

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@1.0.0-beta.7

## 1.0.0-beta.6

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies [b99736b]
- Updated dependencies
  - @pie-qti/ims-cp-core@1.0.0-beta.6

## 1.0.0-beta.5

### Patch Changes

- e7188e4: Harden and unify the archive-safety boundary that was duplicated per platform:
  
  - **Shared limit rules**: `resolveLimit` and `exceedsCompressionRatio` (entry-count, size, and compression-bomb caps for untrusted packages) now live once in `@pie-qti/ims-cp-core`; the Node and browser packages import them instead of carrying drifted copies.
  - **Node manifest hrefs fail closed**: `loadResolvedManifest` previously normalized hostile hrefs — an absolute href like `/etc/passwd` was silently rewritten to `etc/passwd` inside the package. Absolute, protocol-bearing, or encoded-traversal `href`/`file`/`xml:base` values are now rejected with an error, matching the browser's grammar (which drops them). Escape attempts keep throwing.
  - **Browser persistence is opt-in**: `openPackage` no longer saves every opened package to `sessionStorage` by default (a quota-bound, text-only snapshot that dropped all binary files on restore — large packages failed to open at all). Pass `persist: true` to keep the old behavior.
- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies [e7188e4]
- Updated dependencies [93df941]
- Updated dependencies
- Updated dependencies [b668938]
  - @pie-qti/ims-cp-core@1.0.0-beta.5

## 1.0.0-beta.4

### Patch Changes

- fb2b4e2: Converge the zip-extraction safety policy into `@pie-qti/ims-cp-core` (new `./archive-limits` subpath and root exports: `ArchiveExtractionLimits`, `DEFAULT_ARCHIVE_EXTRACTION_LIMITS`, `resolveArchiveLimit`, `exceedsCompressionRatio`). The identical guardrail constants (100 MB compressed / 250 MB uncompressed / 1000 entries / compression-ratio 200), limit validation, and ratio math were copy-pasted across the jszip (browser), unzipper (node), and adm-zip (storage) engines and could drift independently; all three now share the one authority. Engine-specific checks (per-entry size sanity, symlink guards, per-file size limits) remain with each engine. `@pie-qti/storage` gains a dependency on `@pie-qti/ims-cp-core` for the shared policy.
- Updated dependencies [fb2b4e2]
  - @pie-qti/ims-cp-core@1.0.0-beta.4

## 1.0.0-beta.3

### Patch Changes

- Updated dependencies [c408053]
  - @pie-qti/ims-cp-core@1.0.0-beta.3

## 1.0.0-beta.2

### Patch Changes

- @pie-qti/ims-cp-core@1.0.0-beta.2

## 1.0.0-beta.1

### Patch Changes

- @pie-qti/ims-cp-core@1.0.0-beta.1

## 1.0.0-beta.0

### Patch Changes

- Updated dependencies [0d99546]
- Updated dependencies [0edef83]
- Updated dependencies [953e5d1]
  - @pie-qti/ims-cp-core@1.0.0-beta.0

## 0.1.28

### Patch Changes

- @pie-qti/ims-cp-core@0.1.28

## 0.1.27

### Patch Changes

- @pie-qti/ims-cp-core@0.1.27

## 0.1.26

### Patch Changes

- Updated dependencies [ff00d31]
  - @pie-qti/ims-cp-core@0.1.26

## 0.1.25

### Patch Changes

- @pie-qti/ims-cp-core@0.1.25

## 0.1.24

### Patch Changes

- @pie-qti/ims-cp-core@0.1.24

## 0.1.23

### Patch Changes

- @pie-qti/ims-cp-core@0.1.23

## 0.1.22

### Patch Changes

- @pie-qti/ims-cp-core@0.1.22

## 0.1.21

### Patch Changes

- @pie-qti/ims-cp-core@0.1.21

## 0.1.20

### Patch Changes

- @pie-qti/ims-cp-core@0.1.20

## 0.1.19

### Patch Changes

- @pie-qti/ims-cp-core@0.1.19

## 0.1.18

### Patch Changes

- bd51a94: Treat a backslash in a ZIP entry path as a path separator when extracting.

  ZIP requires `/` as the separator, but some Windows producers emit `\`. On POSIX those entries previously extracted to single files whose _names_ contained a backslash — `items\q1.xml` instead of `items/q1.xml`. Because `@pie-qti/ims-cp-core` canonicalizes `\` to `/` before resolving hrefs, such a package extracted without error and then had **every resource unresolvable**, which reads as an empty or broken package rather than as an extraction problem.

  `extractZipToDirSafe` (and `extractZipToDirStream`, which delegates to it) now normalizes entry separators before resolving the output path, matching what `unzip` does with the same archives. Normalization runs ahead of the traversal checks, so `..\..\escape` and `\absolute` are still rejected.

  - @pie-qti/ims-cp-core@0.1.18

## 0.1.17

### Patch Changes

- Updated dependencies [76311bb]
  - @pie-qti/ims-cp-core@0.1.17

## 0.1.16

### Patch Changes

- 3c56bd9: Generate identifiers from a CSPRNG and fix a non-uniform shuffle.

  - `item-player`: `createSessionGuid` previously fell back to `Math.random()` when
    `crypto.randomUUID` was unavailable — which is precisely the case when the player is
    served over plain HTTP, since `randomUUID` is restricted to secure contexts. It now
    falls back to `crypto.getRandomValues`, and throws a descriptive error if no Web Crypto
    API is present at all rather than silently producing predictable session GUIDs.
  - `ims-cp-node`: temporary extraction directories are now created with `fs.mkdtemp`
    instead of a `Date.now()` + `Math.random()` name. The old name was predictable and was
    built before the directory was created, so a local attacker could pre-create the path or
    plant a symlink there. `mkdtemp` creates the directory atomically with mode `0700`
    (previously `0755`, i.e. readable by other local users).
  - `assessment-player`: `ReferenceBackendAdapter` item-bank selection used
    `sort(() => Math.random() - 0.5)`, which is not a uniform shuffle — measured over 60k
    trials it left the first element in place 21.9% of the time against an expected 16.7%.
    Replaced with the Fisher-Yates helper already used by `AssessmentPlayer`.

- 5a4e39a: Normalize `repository.url` to the `git+https://` form.

  npm was rewriting this field at publish time and warning about it:

  ```
  npm warn publish "repository.url" was normalized to "git+https://github.com/pie-framework/pie-qti.git"
  ```

  Beyond silencing that warning, npm requires `repository.url` to match the GitHub
  repository exactly when generating provenance attestations, so this is a prerequisite
  for moving publishing to trusted publishing (OIDC). No runtime or API change.

- 22db6c6: Harden QTI content, package, upload, and assessment resource boundaries; make the player custom
  elements self-contained and registration-safe for NPM consumers; and correct confirmed QTI
  mapping, processing-template, record, extended-text, position-object, PCI, navigation, timing, and
  assessment XML delivery behavior.
- Updated dependencies [5a4e39a]
  - @pie-qti/ims-cp-core@0.1.16

## 0.1.15

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.15

## 0.1.14

### Patch Changes

- @pie-qti/ims-cp-core@0.1.14

## 0.1.13

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.13

## 0.1.12

### Patch Changes

- @pie-qti/ims-cp-core@0.1.12

## 0.1.11

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.11

## 0.1.10

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.10

## 0.1.9

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.9

## 0.1.8

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.8

## 0.1.7

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.7

## 0.1.6

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.6

## 0.1.5

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.5

## 0.1.4

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.4

## 0.1.3

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.3

## 0.1.2

### Patch Changes

- Temporary release changeset: patch all publishable packages to keep lockstep versions.
- Updated dependencies
  - @pie-qti/ims-cp-core@0.1.2
