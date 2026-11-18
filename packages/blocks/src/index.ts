import { type Block, type BlockInit, createBlock } from '@ssb/schema';

import { blockDefinitions } from './registry.gen.js';
import { createRegistry } from './registry.js';

/** Every block in src/blocks/, found automatically (see scripts/generate-registry.mjs). */
export const registry = createRegistry(blockDefinitions);

/**
 * A new block of a registered type with the definition's default props and style.
 * Throws for unknown types.
 */
export function newBlock(
  type: string,
  init: Omit<BlockInit, 'props'> & { props?: Record<string, unknown> } = {},
): Block {
  const definition = registry.get(type);
  if (!definition) throw new Error(`Unknown block type "${type}"`);
  return createBlock(type, {
    ...init,
    props: { ...definition.defaults, ...init.props },
    // A copy, so two new blocks never share one style object.
    style:
      init.style ?? (JSON.parse(JSON.stringify(definition.defaultStyle ?? {})) as Block['style']),
  });
}

export { a11yMessage, a11yMessages, type A11yRuleId, checkA11y, parseProps } from './a11y.js';
export {
  baseCss,
  blockClass,
  type CssOptions,
  generateCss,
  maxWidthValues,
  styleDeclarations,
  textSizes,
  tokenCss,
  typeClass,
} from './css.js';
export {
  type A11yContext,
  type A11yIssue,
  type A11yRule,
  type A11ySeverity,
  type AnyBlockDefinition,
  type BlockCategory,
  type BlockDefinition,
  type BlockLabels,
  defineBlock,
  type PropLabel,
  type RenderContext,
  type SketchShape,
  type SketchSignature,
  type TypedBlock,
} from './defineBlock.js';
export {
  fontById,
  fontFaceCss,
  type FontFile,
  fontFiles,
  type FontInfo,
  fonts,
  type FontSubset,
  fontSubsets,
  type FontWeight,
  headingWeight,
  textFonts,
} from './fonts.js';
export { siteFontIds } from './siteFonts.js';
export { type Atmosphere, atmospheres } from './atmosphere.js';
export { cardLooks, cardVariants } from './blocks/card.js';
export { accentStyles, type AccentStyle } from './blocks/heading.js';
export { marqueeTones, parseMarquee } from './blocks/marquee.js';
export {
  sceneCompositions,
  sceneDepths,
  sceneFocus,
  sceneHeights,
  scenePlaques,
} from './blocks/scene.js';
export { stickerAligns, stickerMotions, stickerPoses, stickerSizes } from './blocks/sticker.js';
export { type Edge, edges } from './edges.js';
export { type FaqItem, parseFaq } from './blocks/faq.js';
export { type GalleryPicture, parseGallery } from './blocks/gallery.js';
export { type MenuLink, parseMenuLinks } from './blocks/navigation.js';
export { illustrationMotions } from './blocks/illustration.js';
export {
  sectionHeights,
  sectionMotions,
  sectionOverlays,
  sectionTextures,
  sectionTones,
} from './blocks/section.js';
export { parseStats, type Stat } from './blocks/stats.js';
export { type IconId, iconIds, iconSvg } from './icons.js';
export { type IllustrationId, illustrationIds, illustrationSvg } from './illustrations.js';
export { type VideoSource, videoSource } from './blocks/video.js';
export { escapeHtml, safeUrl } from './html.js';
export { type BlockRegistry, createRegistry } from './registry.js';
export {
  type DocumentOptions,
  renderBlock,
  renderDocument,
  renderPage,
  type RenderOptions,
} from './render.js';
export { type SiteStrings, siteStrings, stringsFor } from './strings.js';
