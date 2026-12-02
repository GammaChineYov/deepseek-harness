/**
 * Builtin audio metadata and keyed document-body registration.
 *
 * The suffixes listed here are containers a browser plays natively; other
 * audio containers (`.wma`, `.aiff`) stay unclaimed so the preview keeps its
 * "cannot preview" empty state instead of offering a player that would always
 * fail. Content delivery is `renderer`: this body never asks the document owner
 * for bytes, it points the element at the file route.
 */
import type {} from '@deepseek-ai/dsh-client-ui-file-drag/client'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '../index.ts'
import type { DocumentPreviewDefinition } from '../document/registry.ts'
import { AudioBody } from './AudioBody.tsx'
import { en, ja, es, fr, de, ru, pt, zh } from './locales.ts'

/** Audio implementation identity, shared by metadata and the keyed slot. */
export const AUDIO_BODY_ID = '@deepseek-ai/dsh-client-ui-sidebar-documentpreview/audio'

/** Audio suffixes a browser can decode without conversion. */
export const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'opus', 'flac'] as const

/**
 * Describe the builtin audio renderer independently from its keyed body slot.
 * @param title - locale-owned implementation name.
 * @returns metadata for playable audio files.
 */
export function audioBodyDefinition(title: () => string): DocumentPreviewDefinition {
  return {
    id: AUDIO_BODY_ID,
    extensions: AUDIO_EXTENSIONS,
    binaryExtensions: AUDIO_EXTENSIONS,
    priority: 'builtin',
    title,
    loading: 'renderer',
    wrap: false,
  }
}

/**
 * Register the audio dictionary, metadata, and body with reversible effects.
 * @param ctx - owning plugin context.
 */
export function apply(ctx: Context): void {
  const t = ctx.locale.bind('sidebarAudio')
  ctx.effect(() => ctx.locale.register('sidebarAudio', { zh, en, ja, es, fr, de, ru, pt }), 'document-audio: dictionaries')
  ctx.effect(() => ctx.documentPreviews.register(audioBodyDefinition(() => t('title'))), 'document-audio: metadata')
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document', key: AUDIO_BODY_ID, locale: 'sidebarAudio',
  }, AudioBody)), 'document-audio: body')
}
