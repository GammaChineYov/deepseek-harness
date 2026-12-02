/** Audio metadata, keyed slot, dictionary, and disposal registration. */
import { Context } from '@deepseek-ai/cordis'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocumentPreviewRegistry } from '../src/client/document/registry.ts'
import { unviewableBinaryPath } from '../src/client/document/unviewable.ts'
import { AudioBody } from '../src/client/audio/AudioBody.tsx'
import { apply, AUDIO_BODY_ID, AUDIO_EXTENSIONS, audioBodyDefinition } from '../src/client/audio/index.ts'
import { de, en, es, fr, ja, pt, ru, zh } from '../src/client/audio/locales.ts'

let dispose: (() => Promise<void>) | undefined
afterEach(async () => { await dispose?.(); dispose = undefined })

describe('audio registration', () => {
  it('claims browser-decodable audio suffixes as a builtin renderer-owned body', () => {
    const title = vi.fn(() => 'localized audio')
    const definition = audioBodyDefinition(title)
    expect(definition).toMatchObject({
      id: AUDIO_BODY_ID,
      extensions: AUDIO_EXTENSIONS,
      binaryExtensions: AUDIO_EXTENSIONS,
      priority: 'builtin',
      title,
      loading: 'renderer',
      wrap: false,
    })
    // Bytes never travel through the document owner: the element streams them,
    // so the definition must not ask for a complete-file read.
    expect(definition.loading).not.toBe('bytes-complete')
    expect(title).not.toHaveBeenCalled()
    expect(definition.title()).toBe('localized audio')
  })

  it('leaves audio containers no browser plays to the unsupported empty state', () => {
    for (const extension of AUDIO_EXTENSIONS) expect(unviewableBinaryPath(`track.${extension}`)).toBe(false)
    for (const extension of ['wma', 'aiff', 'aif']) expect(unviewableBinaryPath(`track.${extension}`)).toBe(true)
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
    for (const extension of AUDIO_EXTENSIONS) {
      expect(registry.candidates(`TRACK.${extension}`).map(entry => entry.id)).toEqual([AUDIO_BODY_ID])
    }
    expect(registry.getSnapshot()[0]?.title()).toBe(en.title)
    expect(dictionaries.get('sidebarAudio')).toEqual({ zh, en, ja, es, fr, de, ru, pt })
    expect(register).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      name: 'sidebar.right.tab.document', key: AUDIO_BODY_ID, locale: 'sidebarAudio',
    }), AudioBody)
    await dispose()
    expect(registry.getSnapshot()).toEqual([])
    expect(bodies.size).toBe(0)
    expect(dictionaries.size).toBe(0)
  })
})
