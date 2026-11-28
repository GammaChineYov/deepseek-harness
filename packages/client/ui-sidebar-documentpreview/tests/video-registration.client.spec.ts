/** Video metadata, keyed slot, dictionary, and disposal registration. */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentPreviewRegistry } from '../src/client/document/registry.ts'
import { unviewableBinaryPath } from '../src/client/document/unviewable.ts'
import { VideoBody } from '../src/client/video/VideoBody.tsx'
import { apply, VIDEO_BODY_ID, VIDEO_EXTENSIONS, videoBodyDefinition } from '../src/client/video/index.ts'
import { de, en, es, fr, ja, pt, ru, zh } from '../src/client/video/locales.ts'

let dispose: (() => Promise<void>) | undefined
afterEach(async () => { await dispose?.(); dispose = undefined })

describe('video registration', () => {
  it('claims browser-decodable video suffixes as a builtin renderer-owned body', () => {
    const title = vi.fn(() => 'localized video')
    const definition = videoBodyDefinition(title)
    expect(definition).toMatchObject({
      id: VIDEO_BODY_ID,
      extensions: VIDEO_EXTENSIONS,
      binaryExtensions: VIDEO_EXTENSIONS,
      priority: 'builtin',
      title,
      loading: 'renderer',
      wrap: false,
    })
    // Bytes never travel through the document owner: a video is streamed by the
    // element, so the definition must not ask for a complete-file read.
    expect(definition.loading).not.toBe('bytes-complete')
    expect(title).not.toHaveBeenCalled()
    expect(definition.title()).toBe('localized video')
  })

  it('leaves video containers no browser plays to the unsupported empty state', () => {
    for (const extension of VIDEO_EXTENSIONS) expect(unviewableBinaryPath(`clip.${extension}`)).toBe(false)
    for (const extension of ['mkv', 'avi', 'wmv', 'flv']) expect(unviewableBinaryPath(`clip.${extension}`)).toBe(true)
  })

  it('registers its dictionary and matching keyed body, then removes every contribution', async () => {
    const ctx = new Context()
    const registry = new DocumentPreviewRegistry()
    const dictionaries = new Map<string, unknown>()
    const bodies = new Map<string, unknown>()
    const register = vi.fn((options: { key: string }, body: unknown) => {
      bodies.set(options.key, body)
      return () => { bodies.delete(options.key) }
    })
    ctx.provide('documentPreviews', registry)
    ctx.provide('slots', { inject: (_key: string, callback: () => () => void) => callback(), register } as never)
    ctx.provide('locale', {
      bind: () => (key: keyof typeof en) => en[key],
      register: (name: string, value: unknown) => {
        dictionaries.set(name, value)
        return () => { dictionaries.delete(name) }
      },
    } as never)
    const fiber = ctx.plugin({ apply })
    dispose = async () => { await fiber.dispose() }
    await fiber.await()
    for (const extension of VIDEO_EXTENSIONS) {
      expect(registry.candidates(`CLIP.${extension}`).map(entry => entry.id)).toEqual([VIDEO_BODY_ID])
    }
    expect(registry.getSnapshot()[0]?.title()).toBe(en.title)
    expect(dictionaries.get('sidebarVideo')).toEqual({ zh, en, ja, es, fr, de, ru, pt })
    expect(register).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      name: 'sidebar.right.tab.document', key: VIDEO_BODY_ID, locale: 'sidebarVideo',
    }), VideoBody)
    await dispose()
    expect(registry.getSnapshot()).toEqual([])
    expect(bodies.size).toBe(0)
    expect(dictionaries.size).toBe(0)
  })
})
