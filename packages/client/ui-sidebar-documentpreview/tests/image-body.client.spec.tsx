// @vitest-environment jsdom
import { contextMenuHook } from '@deepseek-ai/dsh-client-test-runtime'
/** Image Blob ownership, media types, pane-contained rendering, and failure states. */
import { useSyncExternalStore } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { TabId } from '@deepseek-ai/dsh-client-ui-dockkit/client'
import { ImageBody, imageMediaType, type ImageBodyProps } from '../src/client/image/ImageBody.tsx'
import { en } from '../src/client/image/locales.ts'
import { createZoomStore, type ZoomState } from '../src/client/zoom/store.ts'

const translations: ReadonlyMap<string, string> = new Map(Object.entries(en))
let createDescriptor: PropertyDescriptor | undefined
let revokeDescriptor: PropertyDescriptor | undefined
const create = vi.fn<(blob: Blob) => string>()
const revoke = vi.fn<(url: string) => void>()

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100)
  createDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL')
  revokeDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL')
  create.mockReset().mockImplementation(() => `blob:https://preview.invalid/${create.mock.calls.length}`)
  revoke.mockReset()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: create })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke })
})

afterEach(() => {
  try { cleanup() } finally {
    if (createDescriptor === undefined) Reflect.deleteProperty(URL, 'createObjectURL')
    else Object.defineProperty(URL, 'createObjectURL', createDescriptor)
    if (revokeDescriptor === undefined) Reflect.deleteProperty(URL, 'revokeObjectURL')
    else Object.defineProperty(URL, 'revokeObjectURL', revokeDescriptor)
    vi.restoreAllMocks()
  }
})

function props(path = 'asset.png', data: Uint8Array<ArrayBuffer> = new Uint8Array([1, 2, 3]),
  instance = createZoomStore().create(), controller = new AbortController()): ImageBodyProps {
  const subscribe = (listener: () => void) => instance.subscribe(listener)
  const snapshot = () => instance.getSnapshot()
  function useStore<T>(selector: (state: ZoomState) => T): T {
    return selector(useSyncExternalStore(subscribe, snapshot))
  }
  return {
    fileDrag,
    useContextMenu: contextMenuHook(vi.fn()),
    resourceAddress: `dsh-resource://file/session/image/${path}`,
    absolutePath: `/store/${path}`,
    version: 'v1',
    content: { kind: 'renderer', revision: 0, loaded: () => {}, failed: () => {}, reload: () => {} },
    wrap: false,
    sessionId: 'image' as SessionId,
    useTabInfo: () => ({ tab: { id: 'image-tab' as TabId, signal: controller.signal } }),
    useResource: () => ({ value: undefined }),
    useStore,
    actions: instance.actions,
    retainTab: vi.fn(),
    scrollportRef: vi.fn(),
    t: (key, params) => {
      const value = translations.get(key) ?? key
      return params === undefined ? value : Object.entries(params)
        .reduce((text, [name, replacement]) => text.replace(`{${name}}`, String(replacement)), value)
    },
  } as ImageBodyProps
}

describe('ImageBody', () => {
  it('streams the file through the route, pinned to its version', async () => {
    const view = render(<ImageBody {...props('asset.png')} />)
    const image = await screen.findByRole('img', { hidden: true })
    const src = new URL(image.getAttribute('src') ?? '', 'http://localhost:3000/')
    expect(src.pathname).toBe('/api/file')
    expect(src.searchParams.get('path')).toBe('/store/asset.png')
    expect(src.searchParams.get('v')).toBe('v1')
    expect(image.getAttribute('decoding')).toBe('async')
    expect(image.getAttribute('draggable')).toBe('true')
    expect(image.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(image.parentElement?.hasAttribute('hidden')).toBe(true)
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 10 })
    fireEvent.load(image)
    expect(image.parentElement?.hasAttribute('hidden')).toBe(false)
    expect(screen.getByRole('button', { name: 'Choose zoom' })).toBeTruthy()
    view.unmount()
  })

  it('reports a decode failure in the alert line', async () => {
    render(<ImageBody {...props('asset.png')} />)
    fireEvent.error(await screen.findByRole('img', { hidden: true }))
    expect(screen.getByRole('alert').textContent).toBe(en.failed)
  })

  it('rejects an unregistered suffix before asking the route for anything', () => {
    render(<ImageBody {...props('notes.txt')} />)
    expect(screen.queryByRole('img', { hidden: true })).toBeNull()
    expect(screen.getByRole('alert').textContent).toBe(en.unsupported)
  })

  it('renders nothing until the metadata version is known', () => {
    const renderer = props('asset.png')
    render(<ImageBody {...renderer} version={undefined} />)
    expect(screen.queryByRole('img', { hidden: true })).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('keeps image zoom without recreating the element', async () => {
    const instance = createZoomStore().create()
    const initial = props('diagram.svg', undefined, instance)
    const view = render(<ImageBody {...initial} />)
    const image = await screen.findByRole('img', { hidden: true })
    Object.defineProperty(image, 'naturalWidth', { configurable: true, value: 200 })
    fireEvent.load(image)
    fireEvent.click(screen.getByRole('button', { name: 'Choose zoom' }))
    fireEvent.click(screen.getByRole('menuitem', { name: '150%' }))
    expect(instance.getSnapshot().byTab['image-tab' as TabId]).toEqual({ kind: 'fixed', scale: 1.5 })
    expect(screen.getByRole('img', { hidden: true })).toBe(image)
    view.rerender(<ImageBody {...props('diagram.svg', undefined, instance)} />)
    expect(screen.getByRole('img', { hidden: true })).toBe(image)
    expect(screen.getByRole('button', { name: 'Choose zoom' }).textContent).toContain('150%')
  })

  it('opens the original image menu from the preview', async () => {
    const p = props('asset.svg')
    const openMenu = vi.fn()
    p.useContextMenu = contextMenuHook(openMenu)
    render(<ImageBody {...p} />)
    const image = await screen.findByRole('img', { hidden: true })
    fireEvent.contextMenu(image, { clientX: 35, clientY: 46 })
    expect(openMenu).toHaveBeenLastCalledWith(expect.objectContaining({
      kind: 'image',
      value: expect.objectContaining({ sessionId: 'image', path: '/store/asset.svg', mediaType: 'image/svg+xml' }),
    }), { x: 35, y: 46 })
  })
})

const fileDrag = { prepare: vi.fn(async () => ({ start: () => true, release: () => {} })), reportFailure: vi.fn() }
