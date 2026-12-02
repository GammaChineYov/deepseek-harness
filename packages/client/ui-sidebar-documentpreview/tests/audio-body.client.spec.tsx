// @vitest-environment jsdom
/** Audio element URL construction: version-pinned, and absent until known. */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { AudioBody, type AudioBodyProps } from '../src/client/audio/AudioBody.tsx'
import { en } from '../src/client/audio/locales.ts'

const t = ((key: keyof typeof en, values?: Record<string, string>) => {
  const template = en[key]
  if (values === undefined) return template
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), template)
}) as AudioBodyProps['t']

afterEach(() => { cleanup(); vi.restoreAllMocks() })

function props(version?: string): AudioBodyProps {
  return {
    absolutePath: '/srv/store/改词/试听.mp3',
    ...version === undefined ? {} : { version },
    content: { kind: 'renderer', revision: 0, loaded: () => {}, failed: () => {}, reload: () => {} },
    resourceAddress: 'dsh-resource://file/session/s/track.mp3',
    wrap: false,
    scrollportRef: () => {},
    addResource: () => {},
    setResources: () => {},
    t,
  } as AudioBodyProps
}

describe('audio body', () => {
  it('pins the file version into the route URL the element requests', () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200 })))
    const { container } = render(<AudioBody {...props('66315:1:2')} />)
    const audio = container.querySelector('audio')
    expect(audio).not.toBeNull()
    const src = new URL(audio?.getAttribute('src') ?? '', 'http://localhost:3000/')
    expect(src.pathname).toBe('/api/file')
    expect(src.searchParams.get('path')).toBe('/srv/store/改词/试听.mp3')
    expect(src.searchParams.get('v')).toBe('66315:1:2')
  })

  it('renders no element until the metadata version is known', () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200 })))
    const { container } = render(<AudioBody {...props()} />)
    expect(container.querySelector('audio')).toBeNull()
  })
})
