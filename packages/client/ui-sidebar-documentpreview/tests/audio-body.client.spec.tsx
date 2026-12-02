// @vitest-environment jsdom
/** Audio element URL construction: the versioned URL comes from a HEAD probe. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { AudioBody, type AudioBodyProps } from '../src/client/audio/AudioBody.tsx'
import { en } from '../src/client/audio/locales.ts'

const t = ((key: keyof typeof en, values?: Record<string, string>) => {
  const template = en[key]
  if (values === undefined) return template
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), template)
}) as AudioBodyProps['t']

afterEach(() => { cleanup(); vi.restoreAllMocks() })

function props(): AudioBodyProps {
  return {
    absolutePath: '/srv/store/改词/试听.mp3',
    content: { kind: 'renderer', revision: 0, loaded: () => {}, failed: () => {}, reload: () => {} },
    resourceAddress: 'dsh-resource://file/session/s/track.mp3',
    wrap: false,
    scrollportRef: () => {},
    addResource: () => {},
    setResources: () => {},
    t,
  } as AudioBodyProps
}

const versioned = 'http://localhost:3000/api/file?path=%2Fsrv%2Fstore%2F%E6%94%B9%E8%AF%8D%2F%E8%AF%95%E5%90%AC.mp3&v=66315%3A1%3A2'

describe('audio body', () => {
  it('hands the element the versioned URL the probe redirects to', async () => {
    const fetch = vi.fn(() => Promise.resolve({ ok: true, status: 200, url: versioned }))
    vi.stubGlobal('fetch', fetch)
    const { container } = render(<AudioBody {...props()} />)
    // Nothing is rendered before the probe answers.
    expect(container.querySelector('audio')).toBeNull()
    await waitFor(() => { expect(container.querySelector('audio')).not.toBeNull() })
    expect(container.querySelector('audio')?.getAttribute('src')).toBe(versioned)
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/file?path='), expect.objectContaining({ method: 'HEAD' }),
    )
  })

  it('reports a missing file instead of playing it', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 404, url: '' })))
    const { container } = render(<AudioBody {...props()} />)
    await waitFor(() => { expect(container.querySelector('[data-document-audio-missing="404"]')).not.toBeNull() })
    expect(container.querySelector('audio')).toBeNull()
  })
})
