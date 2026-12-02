# PRD: Web Component Infrastructure

<!--
  Status: current
  Type: architecture
  Packages: @pie-qti/default-components, @pie-qti/player-elements, @pie-qti/web-component-loaders
  Last reviewed: 2026-11-17
-->

**Status:** current
**Type:** architecture
**Packages:** `@pie-qti/default-components`, `@pie-qti/player-elements`, `@pie-qti/web-component-loaders`
**Last reviewed:** 2026-11-17

---

## Summary

Three packages form the web component layer of the QTI player:

- **`@pie-qti/default-components`** — Svelte 5 components compiled as custom elements (`customElement: true`), one per QTI interaction type. Each component lives in `src/plugins/<type>/`. The package also exports `registerDefaultComponents(registry)` to wire the custom element tag names into the item player's `ComponentRegistry`.
- **`@pie-qti/player-elements`** — Vanilla custom elements for item, section, and assessment rendering that mount and manage Svelte components. These are the public-facing HTML elements that host applications drop into a page. The item element can either own a standalone `ItemSession` or borrow the exact live session supplied by assessment-player through section composition.
- **`@pie-qti/web-component-loaders`** — A single idempotent loader function (`loadPieQtiPlayerElements`) that dynamically imports and awaits the self-contained default runtime. Safe to call from multiple entry points without double-registering.

### Current implementation audit (2026-08-13)

This PRD describes the intended public contract. The following audit notes record the current implementation state:

- `@pie-qti/player-elements/register` now owns a complete default runtime, including the player and
  default interaction elements. Its main entry is registration-free and SSR-safe and exports no
  constructors; manual/custom interaction hosts use the explicitly browser-only `elements` or
  `register-players` subpaths.
- Svelte is bundled into the published JavaScript and is not installed by consumers. The public
  declaration facade is framework-neutral and does not expose `BaseSvelteMountElement`; its one
  deliberate package dependency is `@pie-qti/item-player`, which supplies the exact live
  `ItemSession` and `HtmlContent` contracts used at runtime.
- The item element exposes typed, bubbling/composed `ready`, `response-change`, `submit`, and
  `complete` events plus imperative `submit()`. Its current JavaScript-only configuration includes
  the authoritative `session`, definition `plugins`, security, PNP, PCI, i18n, delivery context,
  processing-fragment resolver/limits, typesetting, rubric placement, and response snapshot inputs.
- The item element exposes `session` only as a JavaScript property. An injected session is borrowed:
  the element subscribes and dispatches against it but never restores, replaces, serializes, or
  disposes it. Without that property, the standalone item path creates and owns a session from
  `itemXml` through `createAssessmentItemDefinition(...).openSession()`.
- The assessment element now accepts an injected authoritative backend/session and requires
  explicit `referenceMode` before constructing `ReferenceBackendAdapter`.

**Update (2026-11-17):** the assessment-test XML facade gap named in earlier audits is closed.
`packages/assessment-player/src/integration/qti-test-parser.ts` parses `timeLimits`, `branchRule`,
section `selection` (including `withReplacement`) and `ordering`, assessment-level outcome
declarations, and `outcomeProcessing`, so nothing outstanding blocks this PRD's `current` status.

---

## Background and rationale

### Why web components (framework-agnostic, Shadow DOM encapsulation)

QTI assessments are embedded in many different host environments: React SPAs, Angular apps, plain HTML, and LMS platforms that impose their own CSS. The item player's core logic is framework-agnostic TypeScript; interaction rendering needs to be equally agnostic.

Web components with Shadow DOM satisfy both requirements:
1. A `<pie-qti-choice>` element can be placed in a React, Angular, or plain HTML page without any framework adapter.
2. Shadow DOM prevents the host's CSS (which may include global resets, normalise stylesheets, or LMS-injected rules) from leaking into the interaction UI.

The alternative — shipping a React component library — would exclude non-React hosts and require a separate Vue, Angular, or vanilla adapter. Svelte's `customElement` compilation option produces standard web components while keeping authoring ergonomics high.

### Why Svelte's customElement compilation rather than a runtime wrapper

Svelte 5 components compiled with `<svelte:options customElement="tag-name"/>` produce self-contained custom elements: the Svelte runtime is bundled with the component, the Shadow DOM is created automatically, and reactive props map to attributes where appropriate. This avoids a manual `connectedCallback/disconnectedCallback` boilerplate for each interaction.

The player-level elements (`QtiItemPlayerElement`, `QtiAssessmentPlayerElement`) do not use Svelte's custom element compilation because they require programmatic lifecycle management: they mount and unmount full Svelte component trees imperatively via `mount`/`unmount`, and they bridge attribute changes to Svelte props via `#syncState()`. This distinction is intentional: interaction components are self-contained, player elements are orchestrators.

### Why `parseJsonProp` is needed (HTML attribute vs Svelte prop duality)

Svelte components compiled as custom elements receive complex data in two ways:

1. **JS property assignment** (framework usage): `element.interaction = { responseId: 'R1', choices: [...] }` — the value is a live JavaScript object.
2. **HTML attribute** (template/server-rendered usage): `<pie-qti-choice interaction='{"responseId":"R1",...}'>` — the value is a serialised JSON string.

Svelte does not JSON-parse these attribute strings: no component declares an attribute type for its props. A prop whose value is always an object (`interaction`, `pnp`) therefore calls `parseJsonProp<T>(prop)` in a `$derived()` to handle both cases; for such a prop a string can only be its JSON text. If a component omits this call, it silently receives a raw string when set via an HTML attribute, producing broken behavior that is difficult to diagnose because it works fine in Svelte-to-Svelte usage.

`parseJsonProp` also handles the string `"null"` (which HTML attributes can't represent as `null`) and non-JSON strings (which are returned as-is).

`response` and `correctResponse` are never parsed as arbitrary JSON: they go through `responseProp`, which keeps the value as given and reads only `null` as no response. A string response is the candidate's text or a choice identifier, and nothing in a string says whether it was meant as JSON. Reading responses as JSON rewrote a typed `1.50` as `1.5` and `1e5` as `100000` under the candidate's cursor, dropped the quotes of `"quoted"`, and lost the answer `null` and the choices identified `true`, `false` or `null`. The one exception is the identifier-list interactions (order, match, associate, gap match, the graphic interactions, a multiple-selection hotspot): their `listResponse` opt-in reads a string that reads as a JSON array as that list, because a list is never a bare string value and an HTML attribute carries a list as its JSON text. The item player, and every host in this repository, sets responses as JavaScript properties.

### Why `qti-change` fires from the root `<div>` rather than the input element

The `qti-change` CustomEvent carries `{ responseId, value }` and must bubble across the Shadow DOM boundary to reach the host (the `composed: true` flag handles this). Dispatching from the input element would work, but:

1. Interaction components may contain multiple input elements (e.g., checkboxes for multiple-choice). Choosing which input fires the event is ambiguous.
2. The `responseId` in `qti-change` is not an attribute of any native input; it is a QTI concept that lives in the interaction data. Firing from a semantically neutral root `<div>` makes clear that this is a component-level event, not a native input event.
3. Consumers that listen for `qti-change` on the custom element's host do not need to filter by input identity.

The pattern in every interaction component is:
```svelte
let rootElement: HTMLDivElement | undefined = $state();
// ...
<div bind:this={rootElement} part="root" ...>
// ...
rootElement.dispatchEvent(createQtiChangeEvent(responseId, value));
```

### Why `ShadowBaseStyles` fallback exists

Shadow DOM prevents DaisyUI/Tailwind CSS loaded in the host document from reaching components. The components use DaisyUI class names (`btn`, `badge`, `alert`, `form-control`, etc.) for layout and interactive affordances.

`ShadowBaseStyles.svelte` provides a minimal re-implementation of these class names inside Shadow DOM using CSS custom properties with safe fallback values. The custom properties (`--color-primary`, `--color-base-content`, etc.) are inherited through Shadow DOM from the host's `:root` or any ancestor, so a host that has DaisyUI installed will automatically theme the components correctly. A host without DaisyUI falls back to readable hardcoded values.

The component is included via `<ShadowBaseStyles />` at the top of each interaction component's markup. This renders nothing visible; it only injects a `<style>` block.

---

## QTI specification alignment

- **Spec version(s):** QTI 2.1 / 2.2 / 3.0
- **Spec section(s):** §4 assessmentItem interaction rendering; QTI 3.0 §7 web component rendering model
- **Known divergences:** none. QTI defines no DOM events for interaction changes; the QTI 3.0 Information Model has no event model at all. `qti-change`, with detail `{ responseId, value, timestamp }`, is this project's own contract. It is dispatched with `bubbles: true` and `composed: true` so it crosses shadow roots.

---

## Functional requirements

- **FR-1:** Each interaction component SHALL register itself as a custom element when its module is imported (side-effectful import of `src/plugins/<type>/<Type>Interaction.svelte`).
- **FR-2:** `registerDefaultComponents(registry)` SHALL register the tag name for every interaction type supported by `@pie-qti/default-components`.
- **FR-3:** Every interaction component SHALL accept its primary data prop either as a JavaScript object or as a JSON-serialised string, producing identical behavior in both cases.
- **FR-4:** Every interaction component SHALL dispatch a `qti-change` CustomEvent with `{ responseId: string, value: unknown, timestamp: number }` from the root element when the candidate's response changes.
- **FR-5:** `qti-change` SHALL have `bubbles: true` and `composed: true` so it crosses the Shadow DOM boundary.
- **FR-6:** `qti-change` SHALL not be dispatched when `role !== 'candidate'` (e.g., scorer or preview mode where the interaction is display-only).
- **FR-7:** Every interaction component SHALL include `<ShadowBaseStyles />` to provide usable styling when the host does not load DaisyUI.
- **FR-8:** Every interaction component SHALL expose a `part="root"` on its outermost element, and `part="option"`, `part="label"`, `part="input"`, `part="text"` (or equivalent semantic part names) for host-side CSS customisation via `::part()`.
- **FR-9:** `QtiItemPlayerElement` SHALL expose attribute-backed `itemXml`, `role`, and `disabled`
  properties. It SHALL expose complex or identity-bearing values only as JavaScript properties,
  including `session`, `plugins`, `responses`, `security`, `pnp`, `pci`, `i18n`, delivery context,
  processing-fragment resolver/limits, `typeset`, and item-body-rubric placement.
- **FR-10:** `QtiItemPlayerElement` SHALL dispatch a `response-change` event with `{ responseId, value, responses }` when the mounted player reports a response change.
- **FR-11:** `QtiItemPlayerElement` SHALL dispatch a `ready` event (microtask-queued) after `connectedCallback`.
- **FR-12:** `loadPieQtiPlayerElements()` SHALL be idempotent: calling it N times SHALL result in
  exactly one dynamic load and SHALL resolve only after `pie-qti-item-player`,
  `pie-qti-assessment-player`, `pie-qti-section-player-splitpane`,
  `pie-qti-section-player-vertical`, and the default interaction custom elements are defined.
- **FR-13:** Interaction components SHALL use `typesetAction` to trigger host-provided math typesetting after render and on DOM mutations.
- **FR-14:** Interaction components in `disabled` state SHALL render non-interactive (native input elements with `disabled`, no `qti-change` events).
- **FR-15:** `QtiItemPlayerElement.session` SHALL be a JavaScript-property-only injection point for a live item session created by `@pie-qti/item-player`. It SHALL NOT be reflected to or parsed from an HTML attribute, because live object identity is not serializable.
- **FR-16:** When `session` is supplied, the item element SHALL render and dispatch commands through that exact object, ignore `responses` as a synchronization source, and leave disposal to the owner. When no session is supplied, the standalone path SHALL create and dispose its own definition/session from `itemXml`.
- **FR-17:** Every interaction component SHALL take `response` and `correctResponse` as values, set as JavaScript properties. A string response SHALL be kept exactly as given, except that an interaction whose response is a list of identifiers SHALL read a string that reads as a JSON array as that list (the form an HTML attribute carries).

---

## Non-functional requirements

- **Accessibility:** All interaction components must meet WCAG 2.2 Level AA. Keyboard navigation must follow ARIA patterns for the interaction type (radio group for single-choice, checkbox group for multiple-choice, etc.). Focus management must survive Svelte reactivity updates without losing focus. Touch targets must be at minimum 44×44 CSS pixels.
- **Performance:** Components must not block the main thread during render. Math typesetting is deferred to `requestAnimationFrame` via `typesetAction`. Shadow DOM construction is handled by the browser natively. Components should not import large dependencies beyond what Vite tree-shakes.
- **Cross-platform:** Must work on desktop (mouse + keyboard) and mobile (touch). The `touchDrag` action from `@pie-qti/qti-common` provides mobile-compatible drag support for drag-and-drop interactions.
- **Security:** HTML content from QTI item bodies and interaction delivery fields is rendered via `{@html ...}` only after the item-player's configured sanitizer and final egress handling. Components do not re-sanitize or mint `TrustedHTML`. Scoped stylesheet text is rendered through its separate style sink rather than concatenated into body HTML.
- **i18n:** Component UI strings are sourced from the `I18nProvider` prop. All user-visible labels must go through `i18n.t(key)` with a hardcoded English fallback string.

---

## Design decisions

### Svelte `customElement` for interaction components; manual `HTMLElement` for player elements

**Decision:** Interaction components use `<svelte:options customElement="tag-name"/>`. Player elements extend `HTMLElement` directly.
**Rationale:** Interaction components are self-contained UI units with a simple props-in/events-out contract. Svelte's custom element compilation handles lifecycle correctly for this case. Player elements need to programmatically mount and unmount full Svelte component trees (which are not themselves custom elements) and must translate DOM attribute changes to Svelte reactive props. The `BaseSvelteMountElement` base class provides a reusable `connectedCallback`/`disconnectedCallback` + `mount`/`unmount` pattern.
**Alternatives considered:** Compile everything as Svelte custom elements. Rejected because the player components have complex async state sync that does not map cleanly to attribute-change callbacks.
**Consequences:** Player elements manage their own `<div style="display:contents">` container and are responsible for calling `unmount()` on `disconnectedCallback` to avoid memory leaks.

### Browser loading: default loader plus lower-level imports

**Decision:** Host applications should use `loadPieQtiPlayerElements()` from `@pie-qti/web-component-loaders` for the bundled browser runtime. The loader imports the self-contained `@pie-qti/player-elements/register` entry, dedupes concurrent calls, and waits for the player and default interaction custom elements to be defined.
**Rationale:** The common host contract should be one loader call, not a list of internal packages the host must remember to import. The lower-level side-effect imports remain available for advanced consumers that supply custom interaction implementations or control registration order.
**Alternatives considered:** Auto-registration on import of the main package entry point. Rejected because server-side transforms and headless consumers should not trigger browser custom-element registration.
**Consequences:** Apps embedding the default runtime do not import `@pie-qti/default-components/plugins` directly. Custom renderer hosts use `@pie-qti/player-elements/elements` or `@pie-qti/player-elements/register-players` and register alternative components intentionally. The main package entry remains registration-free for SSR and non-browser tooling.

### SSR-safe root entry loads no Svelte

**Decision:** The `@pie-qti/player-elements` root exports tag constants, parser helpers, and types only. Every constructor, the item player's included, comes from the browser-only `/elements` subpath, and `@pie-qti/item-player/element-class` extends `HTMLElement` directly.
**Rationale:** Since Svelte 5.59, a compiled component sets up the DOM (`window`, `Element.prototype`, `Node.prototype`) when its module loads. The bundles inline Svelte's browser build, so the server no-op Svelte resolves through export conditions never applies to them, and any compiled component reachable from the root makes it throw on import without a DOM.
**Alternatives considered:** Keeping the item constructor in the root and loading its Svelte implementation on first connect. Rejected: first render becomes asynchronous and `submit()` returns nothing until the chunk loads, to keep an export that SSR code cannot use. Externalizing Svelte so the host's resolver picks the server no-op. Rejected: the elements stop being self-contained, and precompiled output would run against whatever Svelte version the host resolves.
**Consequences:** `tests/ssr-entry.test.ts` imports both the source and the built root without browser globals, and fails when the built root's static import graph contains a Svelte runtime or compiled-component source. Svelte upgrades no longer depend on the client runtime staying inert at import.

### `parseJsonProp` as explicit call, not an automatic Svelte transform

**Decision:** Each component explicitly calls `parseJsonProp<T>` in `$derived()` for every prop whose value is always an object (`interaction`, `pnp`), directly or through `createInteractionShell`. `response` and `correctResponse` go through `responseProp` instead, which keeps the value as given; the identifier-list interactions opt into reading attribute-carried list text (`listResponse`).
**Rationale:** Making it explicit makes the dual-mode contract visible at the call site. An automatic transform (e.g., a preprocessor that wraps every prop) would be invisible and harder to debug, and would also parse responses, whose strings are values.
**Alternatives considered:** Svelte preprocessor; custom store; property decorator.
**Consequences:** New interaction components must remember to call `parseJsonProp` for object props. Omitting it is a silent bug that only manifests when the component is used as an HTML custom element rather than a Svelte component. Calling it on a response is a data-corruption bug: a string answer that reads as JSON is rewritten.

### `::part()` API as the only supported host-side CSS hook

**Decision:** Components expose named `part` attributes on structural elements. No CSS custom properties are exposed for layout (only for theming tokens from the host's DaisyUI config).
**Rationale:** Shadow DOM blocks all external selectors except `::part()`. Exposing CSS variables for layout would require every component to document dozens of variables. A small, stable set of `part` names covering the major structural elements provides a clean extension surface.
**Alternatives considered:** `::slotted()` for host-provided content; CSS custom property API per component; open Shadow DOM (no encapsulation).
**Consequences:** Host-side CSS customisation is limited to structural elements that have an explicit `part` attribute. Components must be careful not to rename or remove parts once published.

### Live sessions cross player-element boundaries by property

**Decision:** The item element accepts an optional live session as a JavaScript property. Assessment-player owns it, section-player forwards it, and the item element borrows it. HTML attributes and JSON props remain for serializable configuration only.
**Rationale:** A live session has object identity, subscriptions, commands, and disposal ownership that cannot survive attribute serialization. Passing responses or serialized state through each layer would create parallel mutable authorities.
**Alternatives considered:** A `session-json` attribute, reconstructing a player inside every element, or synchronizing `responses` in both directions.
**Consequences:** Hosts that need assessment composition assign `element.session = assessment.getCurrentItemSession()`. Standalone hosts may continue to set `itemXml` and `responses`; in that mode the element owns the session it creates. Disconnecting the element never disposes an injected session.

---

## Extension points

| Extension point | Interface/type | How to use | Example |
|----------------|---------------|------------|---------|
| New interaction component | Svelte component with `<svelte:options customElement="tag-name"/>` | Create `src/plugins/<type>/` directory with `<Type>Interaction.svelte` and `index.ts`; import in `src/plugins/index.ts`; register in `registerDefaultComponents` | Add `textEntryInteraction` as `pie-qti-text-entry` |
| Override interaction component | `ComponentRegistry.register()` with higher priority | Call `registry.register(type, { tagName, priority: 10, canHandle: () => true })` after `registerDefaultComponents` | Replace `pie-qti-choice` with a custom rendition for a specific deployment |
| Host math typesetting | `(root: HTMLElement) => void \| Promise<void>` | Pass `typeset` prop to any interaction component | `typeset: (el) => KaTeX.renderMathInElement(el)` |
| Host CSS theming | CSS custom properties on `:root` or ancestor | Set `--color-primary`, `--color-base-content`, etc. | DaisyUI theme switching via `data-theme` attribute |
| Host CSS structural customisation | `::part()` | Write `pie-qti-choice::part(label) { ... }` | Custom border radius on choice labels |
| Player element `security` prop | `PlayerSecurityConfig` | Set `security` property or `security-json` attribute on `<pie-qti-item-player>` | Configure HTML sanitisation and URL policy |
| Borrowed live item session | `QtiItemPlayerElement.session` | Assign a session created by `createAssessmentItemDefinition(...).openSession()` as a JavaScript property | Assessment → section → item-element composition |

---

## Data model / contracts

### `qti-change` event detail

Defined in `@pie-qti/item-player/web-components` as `QTIChangeEventDetail`:

```typescript
interface QTIChangeEventDetail<TValue = InteractionResponseValue | null> {
  responseId: string;   // QTI response identifier (non-empty, required)
  value: TValue;        // The raw component output; its type per interaction is InteractionValueMap[type]
  timestamp: number;    // Date.now() at dispatch time
}
```

`InteractionValueMap` (`packages/item-player/src/interactions/shared/types.ts`) records what each standard component emits — for example `"source target"` pair strings for match, `"x y"` point strings for position-object, and `null` when a component clears its answer. The player normalizes the value into the response declaration (`setResponse`); `Player.getResponses` returns that normalized form.

The event is constructed by `createQtiChangeEvent(responseId, value)` in `src/shared/utils/eventHelpers.ts`. If `responseId` is empty or undefined, the function throws before constructing the event.

### Interaction component props contract

Every interaction component exposes at minimum:

| Prop | Type | Notes |
|------|------|-------|
| `interaction` | `InteractionData \| string` | Primary QTI interaction data; always goes through `parseJsonProp` |
| `response` | varies by type | Current candidate response, set as a JavaScript property; bindable. Never parsed: a string response is the text or identifier itself |
| `correctResponse` | varies by type `\| null` | Set by scorer role, as a JavaScript property; null = not shown. Never parsed |
| `disabled` | `boolean` | Disables all input |
| `role` | `string` | QTI role: `'candidate'`, `'scorer'`, `'testConstructor'` |
| `i18n` | `I18nProvider` | Translation provider from `@pie-qti/i18n` |
| `typeset` | `(el: HTMLElement) => void` | Host math typesetting callback |
| `outcomeValues` | `Record<string, any>` | Used by `processFeedbackInline` for inline feedback display |

### Player-element mount lifecycle contract

`QtiAssessmentPlayerElement` and the section elements share `BaseSvelteMountElement`.
`QtiItemPlayerElement` owns the equivalent mount controller directly so its registration-free class
can also back the legacy `@pie-qti/item-player/element` entry.

- Assessment/section `connectedCallback()` → `_mountOrUpdate()` →
  `mount(this.Component, { target: container, props: getProps() })`.
- Item `connectedCallback()` → its `SvelteMountController.mountOrUpdate()`; property/attribute changes
  update controller props and coalesce a remount when the Svelte instance has no `$set`.
- Every player element's `disconnectedCallback()` unmounts its instance and removes the container.

The container `div` uses `display: contents` so it does not affect layout.

`#syncState()` is an async method with a sequence counter to drop superseded rapid attribute changes: if `syncState` is called twice before the first resolves, the first is discarded.

`QtiItemPlayerElement.session` is intentionally absent from `observedAttributes`. The
`@pie-qti/player-elements` facade aliases `QtiItemSessionReference` directly to the complete
`@pie-qti/item-player` `ItemSession` contract. Consumers pass a session obtained from an
`AssessmentItemDefinition` or assessment composition; it is not JSON data. The element
subscribes to the injected session and emits its normal DOM events, but ownership and disposal stay
with the injecting runtime.

---

## Acceptance criteria

### Functional

```
AC-1: Web component registration on import
  Given: '@pie-qti/default-components/plugins' is imported
  When: customElements.get('pie-qti-choice') is called
  Then: The result is the ChoiceInteraction custom element class (not undefined)

AC-2: qti-change bubbles across Shadow DOM
  Given: A <pie-qti-choice> element is mounted in a page with a valid interaction
         AND a listener is attached to the element itself (not inside the shadow root)
  When: The candidate clicks a radio button
  Then: The listener receives a 'qti-change' event
        AND event.detail.responseId is the interaction's responseId
        AND event.detail.value is the selected choice identifier

AC-3: parseJsonProp — JSON string attribute
  Given: <pie-qti-choice interaction='{"responseId":"R1","choices":[]}'>
  When: The component renders
  Then: It renders without error and treats interaction as the parsed object

AC-4: parseJsonProp — JS object property
  Given: element.interaction is set to a JavaScript object { responseId: 'R1', choices: [] }
  When: The component renders
  Then: Identical behavior to AC-3

AC-5: ShadowBaseStyles provides usable rendering without DaisyUI
  Given: A host page with no Tailwind/DaisyUI CSS loaded
         AND a <pie-qti-choice> element mounted with valid data
  When: The page is rendered
  Then: Buttons are visible with borders, choices have legible text, no unstyled raw HTML

AC-6: Host theming via CSS custom properties
  Given: The host sets --pie-qti-primary: oklch(55% 0.24 142) on :root (green primary)
  When: A <pie-qti-choice> renders
  Then: The focused radio button accent color reflects the custom primary color

AC-7: ::part() customisation
  Given: The host CSS contains: pie-qti-choice::part(label) { background: yellow; }
  When: A <pie-qti-choice> renders
  Then: Each choice label has a yellow background

AC-8: Disabled state blocks qti-change
  Given: A <pie-qti-choice> with disabled={true}
  When: The candidate attempts to click a radio button
  Then: The radio input is not focusable/clickable
        AND no qti-change event is dispatched

AC-9: QtiItemPlayerElement attribute → prop bridge
  Given: <pie-qti-item-player role="scorer"> in HTML
  When: The element connects
  Then: The mounted Svelte component receives role="scorer"
        AND if the role attribute changes to "candidate", the component updates within one frame

AC-10: loadPieQtiPlayerElements idempotency
  Given: loadPieQtiPlayerElements() is called three times concurrently from three modules
  When: All three promises resolve
  Then: customElements.get('pie-qti-item-player') is defined exactly once
        AND customElements.get('pie-qti-choice') is defined exactly once
        AND the dynamic load for player and default interaction registration is executed exactly once

AC-11: response-change event from player element
  Given: A <pie-qti-item-player> with a valid QTI item XML
  When: The embedded interaction fires a qti-change event
  Then: The player element dispatches a response-change CustomEvent at the element boundary
        AND event.detail.responses contains all current responses keyed by responseId
```

```
AC-12: JavaScript-only live session injection preserves identity and ownership
  Given: A live ItemSession owned by AssessmentPlayer
  When: element.session is assigned and the element is connected
  Then: the mounted item component reads, presents, and dispatches through that same session
        no session attribute is observed or serialized
  When: the element disconnects
  Then: the injected session remains active and is not disposed by the element
```

### Accessibility

```
AC-A1: Keyboard navigation — choiceInteraction (single)
  Given: A pie-qti-choice with maxChoices=1 and three options
  When: Tab focuses the first radio input AND arrow keys are pressed
  Then: Focus moves between radio inputs in group
        AND the focused radio is selected (arrow-key-selects radio semantics)

AC-A2: Focus ring visible on focus-visible
  Given: A <pie-qti-choice> without host focus-ring overrides
  When: A choice label receives keyboard focus (focus-visible)
  Then: An outline is visible with at least 2px width at 3:1 contrast ratio

AC-A3: ARIA role and labelling
  Given: A pie-qti-choice with a prompt text
  When: Inspecting the accessibility tree
  Then: Each radio/checkbox has an accessible name from its label text
        AND the group has a role="group" or role="radiogroup" with an accessible name
```

### Edge cases

```
AC-E1: interaction prop is null or undefined
  Given: <pie-qti-choice> with no interaction prop set
  When: The component renders
  Then: An error message is shown inside the component (not an uncaught exception)
        AND no qti-change event is dispatched

AC-E2: typesetAction with no typeset function
  Given: A <pie-qti-choice> without a typeset prop
  When: The component renders
  Then: No error is thrown; raw math notation remains in place (no crash)

AC-E3: QtiItemPlayerElement disconnectedCallback cleans up
  Given: A <pie-qti-item-player> that was connected and mounted a Svelte component
  When: The element is removed from the DOM
  Then: The Svelte component is unmounted (unmount() called)
        AND no residual event listeners remain from the mounted component
        AND an element-owned standalone session is disposed
        AND an injected session is not disposed

AC-E4: A string response that reads as JSON stays as written
  Given: A <pie-qti-extended-text> bound to a string response
  When: The candidate types 1.50, or the host sets element.response = '1.50'
        (likewise '1e5', 'true', 'null', '"quoted"', '[1]')
  Then: The field shows exactly that text
        AND qti-change reports exactly that string
  Given: A <pie-qti-choice> whose choices are identified "true", "false" and "null"
  When: The host sets element.response to one of those identifiers
  Then: That choice is selected
```

---

## Open questions

- [ ] `textEntryInteraction` and `inlineChoiceInteraction` are first-class standard interaction modules now — extractors and inline placement live in `packages/item-player/src/interactions/text-entry/` and `inline-choice/`, and they are delivered through the same pipeline as block interactions (rendering now lives in the dedicated `InlineTextEntry.svelte` / `InlineChoice.svelte` components that `ItemBody.svelte` mounts at the authored position). `@pie-qti/default-components` still ships no standalone custom elements for them; they mount inline within the composed body flow. Is a standalone element form (e.g. `pie-qti-text-entry`) needed for hosts that would place an inline interaction outside a composed body?
- [ ] The `ShadowBaseStyles` component duplicates a subset of DaisyUI class definitions. When DaisyUI 5 changes its class names (it is moving to `btn-primary` → `btn btn-primary` semantics in some versions), these need to be kept in sync. Is there a test or CI check that catches this drift?
- [ ] Define a facade-owned assessment config and secure backend/resolver injection contract without exposing `BackendAssessmentPlayerConfig` or other implementation-package types.

---

## Related

- QTI spec: QTI 3.0 rendering model; ARIA authoring practices (radiogroup, checkbox group)
- Implementation: `packages/default-components/src/`, `packages/player-elements/src/`, `packages/web-component-loaders/src/`
- Adjacent PRDs: `architecture/item-player.md`, `systems/theming.md`, `systems/accessibility.md`
- Existing docs: `packages/default-components/STYLING.md`, `docs/ARCHITECTURE.md` (Theming & styling section)
