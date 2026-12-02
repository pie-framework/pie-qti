/**
 * Registration-free, SSR-safe public entry: constants, parser helpers and types.
 *
 * Nothing here may import compiled Svelte, even transitively: Svelte components
 * set up the DOM when their module loads. Constructors live at
 * `@pie-qti/player-elements/elements`; the side-effectful default runtime lives
 * at `@pie-qti/player-elements/register`.
 */

export {
	QTI_ASSESSMENT_PLAYER_TAG,
	QTI_ITEM_PLAYER_TAG,
	QTI_SECTION_PLAYER_SPLITPANE_TAG,
	QTI_SECTION_PLAYER_VERTICAL_TAG,
} from './constants.js';
export type {
	QtiItemPlayerCompleteDetail,
	QtiItemPlayerElement,
	QtiItemPlayerErrorCode,
	QtiItemPlayerErrorDetail,
	QtiItemPlayerEventMap,
	QtiItemPlayerResponseChangeDetail,
	QtiItemPlayerResponseMap,
	QtiItemPlayerSubmissionResult,
	QtiItemPlayerSubmitDetail,
} from './elements/QtiItemPlayerElement.js';
export type { QtiItemMap } from './qti/resolveItems.js';
export { parseAssessmentTestXml } from './qti/parseAssessmentTest.js';
export { resolveItemsForAssessment } from './qti/resolveItems.js';
export type {
	ParsedAssessmentItemRef,
	ParsedAssessmentSection,
	ParsedAssessmentTest,
	ParsedTestPart,
} from './qti/types.js';

// Make browser-facing custom-element and event types available without loading
// their implementations in SSR/Node environments.
export type {
	QtiAssessmentAutosaveChangeDetail,
	QtiAssessmentAutosaveFailedDetail,
	QtiAssessmentErrorDetail,
	QtiAssessmentItemChangeDetail,
	QtiAssessmentLoadErrorDetail,
	QtiAssessmentPauseDetail,
	QtiAssessmentPlayerEventMap,
	QtiAssessmentPlayerElement,
	QtiAssessmentResponseChangeDetail,
	QtiAssessmentScopeTimeExpiredDetail,
	QtiAssessmentSectionChangeDetail,
	QtiAssessmentSessionFinalizedDetail,
	QtiAssessmentSubmitDetail,
	QtiAssessmentTimeExpiredDetail,
	QtiSectionDisplaySettingsEvent,
	QtiSectionFrameworkError,
	QtiSectionItemPaneReadyDetail,
	QtiSectionPlayerSplitPaneElement,
	QtiSectionPlayerEventMap,
	QtiSectionPlayerVerticalElement,
	QtiSectionResponseDeltaEvent,
} from './elements.js';
