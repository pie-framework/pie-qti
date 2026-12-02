# PIE-QTI

![QTI 2.1, 2.2 & 3.0 Coverage](https://img.shields.io/badge/QTI%202.1%2C%202.2%20%26%203.0-Partial-orange)
![Interactions](https://img.shields.io/badge/Interaction%20extractors-22-blue)
![Tests](https://img.shields.io/badge/Tests-2700%2B-success)
![Accessibility](https://img.shields.io/badge/Accessibility-Tested-blue)
![TypeScript](https://img.shields.io/badge/TypeScript-Strict-blue)

This project provides two major capabilities:

1. **QTI 2.1, 2.2 & 3.0 Players** — Standards-oriented item and assessment players with a shared version-normalization architecture
2. **PIE ↔ QTI Transformation Framework** — Bidirectional transforms between QTI and PIE, with CLI and IMS Content Package support

📚 **[Live Examples](https://qti.pie-framework.org/examples/)**

![QTI Player Examples](docs/images/examples-screenshot-1.png)

> **Project Status**: The players have broad clean-room coverage and every gap in [SPEC-GAPS-PLAN.md](docs/SPEC-GAPS-PLAN.md) is closed, but they are not certified: the official-suite evidence on record is from the `0.1.21` candidate and is refreshed against the next published beta. The transform framework is under active development. See [STATUS.md](STATUS.md) for details.

---

> [!WARNING]
> This project is on the 1.0.0-beta line: APIs may still change and formal QTI certification is still in progress. Evaluate the documented delivery limits for your content profile, use a backend-authoritative assessment integration, and contact the maintainers before adopting it for a non-trivial production system.

---

## Why This Project Exists

[PIE](https://pie-framework.org/) (Portable Interactions and Elements) is a complete framework for playing and authoring assessment items, sponsored by [Renaissance Learning](https://www.renaissance.com/) with implementation partner [MCRO](https://mcro.tech/).

Many Renaissance partners exchange content in **QTI format**, so bidirectional QTI ↔ PIE transformation is essential. This project **open sources that transformation framework** for partners and the broader community.

We also built a **standards-oriented QTI player** because a modern, open-source option was missing—and we needed one for previewing, analysis, and "convert then render" workflows.

---

## Part 1: QTI Players

> **Status**: Pre-1.0 with broad item-delivery coverage. Do not interpret the registered interaction count or clean-room certification matrix as a claim that every schema-valid QTI item/test is playable. See [STATUS.md](STATUS.md) and the [spec-gap plan](docs/SPEC-GAPS-PLAN.md).

Full-featured players for rendering QTI assessment content in the browser.

### Version-Agnostic Architecture

The players use a unified architecture that supports both QTI 2.2 and 3.0 through automatic version detection:

- **QTI 2.2 syntax family** — camelCase elements (`choiceInteraction`, `itemBody`)
- **QTI 3.0** — kebab-case with `qti-` prefix (`qti-choice-interaction`, `qti-item-body`)
- **Common Internal Model** — Both versions convert to the same canonical representation
- **Compatible player entry points** — Existing QTI 2.2 callers use the same version-agnostic API

See [`@pie-qti/qti-common`](packages/qti-common/README.md) for the version abstraction layer.

### Item Player (`@pie-qti/item-player`)

Renders and scores individual QTI items:

- **Standard and portable interaction extraction** — Broad QTI 2.x/3.0 rendering coverage, including spec-conformant QTI 2.x and 3.0 PCI (host-resolver page realm plus an opt-in sandboxed execution engine); remaining conformance work is tracked in the spec-gap plan
- **Response processing AST/evaluator** — Broad operator coverage, typed record fields, canonical fixed-template behavior for the supported URI set, and explicit host-resolved processing fragments
- **Role/view-aware rendering** — candidate, scorer, author, tutor, proctor, testConstructor
- **Adaptive items** — Multi-attempt workflows with progressive feedback
- **Accessible** — Full keyboard navigation and screen reader support (follows WCAG 2.2 Level AA guidelines)
- **Iframe isolation mode** — Optional secure rendering for untrusted content

### Assessment Player (`@pie-qti/assessment-player`)

Orchestrates multi-item assessments:

- **Navigation mode model** — Per-testPart linear/nonlinear and individual/simultaneous modes are preserved; linear parts prohibit return after advancing
- **Sections & hierarchy runtime** — Ordered nested sections, external section refs, controls, rubrics, weights, feedback, dynamic preconditions, and section/testPart branch execution are retained and evaluated from raw XML
- **Selection & ordering runtime** — Raw XML selection, required/fixed children, and shuffle are preserved; `withReplacement` clones materialize as distinct sequence-indexed sessions
- **Time-limit runtime** — Independent item/section/testPart/assessment clocks, save/resume, maximums, `minTime` enforcement, and deterministic-clock edge coverage
- **Item session control** — Max attempts, review/skip, response validation
- **State persistence** — Auto-save with resume capability
- **Outcome processing** — Scoring templates (total, weighted, percentage, pass/fail)
- **Backend adapter** — Mandatory boundary for authoritative scoring in production; raw answer-bearing assessment XML uses the local reference adapter only after explicit `referenceMode` opt-in for preview/offline delivery

### Extensibility (Docs)

The player architecture separates QTI logic from UI rendering:

- **Plugin system** (`AssessmentItemDefinitionPlugin`) — Register custom extractors and components when building an item definition
- **Registries** — Priority-based `ExtractionRegistry` and `ComponentRegistry`
- **Typesetting hook** — Host-provided math rendering (KaTeX adapter included)
- **Custom operators** — Support for `<customOperator>` elements

See the [ACME Likert plugin](packages/acme-likert-plugin/) for a complete extensibility example.

### Theming

Components render via web components (Shadow DOM) with a CSS variable contract:

- **Theme tokens** — PIE-QTI CSS variables (`--pie-qti-*`) with DaisyUI bridge support
- **`::part()` hooks** — Stable part names for host-side style refinement
- **Zero-CSS fallback** — Components render correctly with no host styles

See [STYLING.md](packages/default-components/STYLING.md) for the full styling contract.

### Internationalization (i18n)

The player UI supports multiple languages with runtime locale switching:

- **Type-safe translations** — TypeScript autocomplete for all message keys
- **Runtime switching** — A player's `locale` attribute changes its language in place, without a page reload
- **Language negotiation** — Regional and POSIX tags reach their language's catalog (`es-MX` → `es`, `ar_SA` → `ar`); the host owns the locale and the package reads no storage
- **Custom translations** — Clients provide complete locale bundles or override specific strings
- **Small bundle** — <10 KB gzipped (core + default locale)

See [`@pie-qti/i18n`](packages/i18n/) for the complete i18n API and [custom translation examples](packages/i18n/README.md#custom-translations).

---

## Part 2: PIE ↔ QTI Transformation Framework

> **Status**: Under active development

Bidirectional transformation between QTI XML and PIE JSON: QTI → PIE ingest, plus PIE → QTI 2.2 and QTI 3.0 export.

### Architecture Overview

The transformation framework provides a plugin-based architecture for converting between assessment formats:

![QTI Transform Engine Architecture](docs/images/qti-transform-engine.png)

The engine orchestrates transformations through:

- **Plugin Registry** — Priority-based plugin selection (vendor plugins override defaults)
- **Transform Engine** — Format detection, plugin matching, and execution
- **Extensibility System** — Custom transformers, asset resolvers, and vendor-specific handlers

See [Transformation Engine Documentation](docs/TRANSFORMATION-ENGINE.md) for complete architecture details.

### Transform Capabilities

**QTI → PIE** (`@pie-qti/to-pie`)

- Supports QTI 2.1 and 2.2, with QTI 3.0 items normalized to the 2.2 vocabulary on ingest
- Lossless round-trip from the PIE source sidecar while the QTI item is unchanged
- Best-effort semantic transformation otherwise
- Vendor extension system for custom QTI variants

**PIE → QTI** (`@pie-qti/pie-to-qti2`)

- Lossless reconstruction when PIE contains embedded QTI and its config is unchanged
- Generator registry for custom PIE model handling
- IMS Content Package generation (`imsmanifest.xml`)
- Output validates against the QTI 2.2 XSD, or the QTI 3.0 schemas with `targetVersion: '3.0'`, and carries response processing ([status](packages/pie-to-qti2/docs/QTI-COMPLIANCE.md#conformance-status))

### Extension Points

The transform pipeline is extensible at the package level. Production import workflows belong in host applications; this repository ships the reusable transform packages and examples:

- **Transform Plugins** — Add support for custom formats or vendor-specific QTI variants
- **Vendor Extensions** — Customize transformation behavior (detectors, transformers, asset resolvers)
- **Storage Backends** — Implement the `StorageBackend` contract from `@pie-qti/transform-types`; no backend implementations ship in this repository

### CLI (`@pie-qti/transform-cli`)

Command-line tool for batch operations:

```bash
# Transform a single item
bun run pie-qti -- transform input.xml --format qti22:pie --output output.json

# Analyze QTI content
bun run pie-qti -- analyze-qti ./content-package/

# See all commands
bun run pie-qti -- --help
```

---

## Development

```bash
# Install dependencies
bun install

# Build all packages
bun run build

# Run tests
bun run test

# Lint and typecheck
bun run lint
bun run typecheck

# E2E tests (Playwright)
bun run test:e2e

# App deployability checks (docs/demo production builds)
bun run verify:apps:deploy

# Publish readiness (publint, attw, pack, deps, metadata)
bun run verify:publish
```

CI runs the main quality gates on PRs:

- **Lint/type gates:** Biome, Svelte checks, TypeScript, translation coverage, and unit tests
- **End-to-end gate:** Playwright suites against the demo app (`test:e2e`)
- **Certification gate:** `test:certification:public`
- **Accessibility gate:** `verify:a11y`
- **Deployability gate:** `verify:apps:deploy` (apps/docs and apps/demo production buildability)
- **Publishability gate:** `verify:publish:quick` (metadata, exports, publint, attw, pack, deps, source exports)

Release behavior is lockstep and patch-only for publishable `packages/*`:

- a release is a version commit on `develop`, promoted to `master`, where the Release workflow
  publishes through npm trusted publishing; see [.github/BRANCHING_STRATEGY.md](.github/BRANCHING_STRATEGY.md#5-releasing-to-production)
- `bun run release:with-version` publishes from a local machine, without provenance, as the
  fallback when the workflow cannot

See [docs/development/publish-verification.md](docs/development/publish-verification.md) for full publish-readiness details.

### GitHub Pages Preview

```bash
bun run verify:apps:deploy
bun run docs:preview
# In another shell, preview the examples app if needed:
bun run preview:pages
```

---

## Documentation

### Architecture & Project Layout

- **[Architecture Guide](docs/ARCHITECTURE.md)** — System design, package map, extensibility, theming, and security
- **[PRD Inventory](docs/prds/INVENTORY.md)** — Canonical rationale and acceptance criteria map
- **[Domain Language](CONTEXT.md)** — Glossary, relationships, and aliases to avoid

### Players

- **[Item Player](packages/item-player/README.md)** — API, interactions, accessibility
- **[Assessment Player](packages/assessment-player/README.md)** — Navigation, scoring, backend integration
- **[QTI Common](packages/qti-common/README.md)** — Version abstraction layer (QTI 2.2 & 3.0)
- **[Styling Contract](packages/default-components/STYLING.md)** — Theming with CSS variables and ::part
- **[Example App](apps/demo/README.md)** — Demo application with all interactions

### Transforms

- **[Transformation Engine](docs/TRANSFORMATION-ENGINE.md)** — Architecture, plugin system, and extensibility
- **[Transformation Guide](docs/PIE-QTI-TRANSFORMATION-GUIDE.md)** — Bidirectional transform overview
- **[Vendor Plugin Guide](docs/VENDOR-TRANSFORM-PLUGIN-GUIDE.md)** — Building custom vendor plugins
- **[Source Profiles](docs/SOURCE-PROFILES.md)** — Real-world QTI source detection and import adaptation
- **[CLI](tools/cli/README.md)** — Command-line batch operations
- **[QTI → PIE](packages/to-pie/README.md)** — QTI to PIE transformer
- **[PIE → QTI](packages/pie-to-qti2/README.md)** — PIE to QTI transformer
- **[IMS Content Packages](packages/pie-to-qti2/docs/MANIFEST-GENERATION.md)** — Manifest generation

### Extensibility

- **[Custom Generators](packages/pie-to-qti2/CUSTOM-GENERATORS.md)** — Adding PIE model support
- **[ACME Likert Plugin](packages/acme-likert-plugin/README.md)** — Player extensibility example
- **[Assessment Player Extensibility](packages/assessment-player/EXTENSIBILITY.md)** — Backend, item-definition, security, and section-host contracts

---

## License

MIT License — see [LICENSE](LICENSE)
