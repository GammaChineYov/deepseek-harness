// @vitest-environment jsdom

import { createRef, StrictMode } from 'react'
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { zh as commonZh } from '@deepseek-ai/dsh-client-locale/src/locales/zh.ts'
import { TurnNavigator, type TurnNavigatorHandle } from '../src/client/chat/TurnNavigator.tsx'
import type { TurnRailItem } from '../src/client/chat/turn-rail-items.ts'
import { zh } from '../src/client/locale.ts'
import { installTurnNavigatorObserver } from './turn-navigator-fixture.ts'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const items: readonly TurnRailItem[] = Array.from({ length: 1_000 }, (_, index) => ({
  turn: index + 1,
  prompt: `prompt ${String(index + 1)}`,
  response: '',
  user: index % 3 === 0,
  inherited: false,
  compacted: false,
  anchor: { kind: 'loaded', key: `turn:${String(index + 1)}` },
}))
const t = makeTranslate(zh, commonZh)

describe('TurnNavigator', () => {
  it('places the latest committed active turn on its first viewport size without scroll commands', () => {
    const observer = installTurnNavigatorObserver(null)
    const onNavigate = vi.fn()
    const view = render(<TurnNavigator items={items} activeTurn={1} busyTurn={null} onNavigate={onNavigate} t={t} />)
    const nav = view.getByRole('navigation')
    const scroller = nav.firstElementChild as HTMLElement
    const scrollTo = vi.spyOn(scroller, 'scrollTo')
    const rect = vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => { throw new Error('synchronous rect read') })
    Object.defineProperty(scroller, 'scrollHeight', { get: () => { throw new Error('scroll extent read') } })
    Object.defineProperty(scroller, 'clientHeight', { get: () => { throw new Error('viewport height read') } })

    view.rerender(<TurnNavigator items={items} activeTurn={1_000} busyTurn={null} onNavigate={onNavigate} t={t} />)
    act(() => { observer.resize(300) })

    expect(scroller.scrollTop).toBe(9_702)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(rect).not.toHaveBeenCalled()
    expect(within(nav).getAllByRole('button').length).toBeLessThan(40)
    expect(view.getByRole('button', { name: '跳转到第 1000 轮' }).getAttribute('aria-current')).toBe('true')
    expect(view.queryByRole('button', { name: '跳转到第 1 轮' })).toBeNull()
  })

  it('exposes separate activation and fixed-height scrolling controls without querying the scroll extent', async () => {
    installTurnNavigatorObserver()
    const ref = createRef<TurnNavigatorHandle>()
    const onNavigate = vi.fn()
    const view = render(<TurnNavigator ref={ref} items={items} activeTurn={1} busyTurn={null} onNavigate={onNavigate} t={t} />)
    await view.findByRole('button', { name: '跳转到第 1 轮' })
    const scroller = view.getByRole('navigation').firstElementChild as HTMLElement
    Object.defineProperty(scroller, 'scrollHeight', { get: () => { throw new Error('scroll extent read') } })
    Object.defineProperty(scroller, 'clientHeight', { get: () => { throw new Error('viewport height read') } })

    await act(async () => { ref.current?.scrollToTurn(500) })
    expect(scroller.scrollTop).toBe(4_846)
    expect(view.getByRole('button', { name: '跳转到第 500 轮' })).toBeTruthy()
    expect(onNavigate).not.toHaveBeenCalled()

    act(() => { ref.current?.activateTurn(700) })
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith(items[699])
    expect(scroller.scrollTop).toBe(4_846)
  })

  it('keeps keyboard focus mounted while scrolling to another virtual range', async () => {
    installTurnNavigatorObserver()
    const ref = createRef<TurnNavigatorHandle>()
    const view = render(
      <StrictMode>
        <TurnNavigator ref={ref} items={items} activeTurn={1} busyTurn={null} onNavigate={vi.fn()} t={t} />
      </StrictMode>,
    )
    const first = await view.findByRole('button', { name: '跳转到第 1 轮' })
    act(() => { first.focus() })
    await act(async () => { ref.current?.scrollToTurn(900) })

    expect(document.activeElement).toBe(first)
    expect(first.isConnected).toBe(true)
    expect(view.getByRole('button', { name: '跳转到第 900 轮' })).toBeTruthy()
    fireEvent.pointerMove(view.getByRole('button', { name: '跳转到第 900 轮' }))
    expect(view.getByRole('tooltip').textContent).toBe('第 900 轮prompt 900')
    act(() => { first.blur() })
    expect(first.isConnected).toBe(false)
  })

  it('quotes the turn\'s prompt size against the route capacity in the card header', async () => {
    installTurnNavigatorObserver()
    const measured: readonly TurnRailItem[] = [
      { turn: 1, prompt: 'a', response: '', user: true, inherited: false, compacted: false, contextTokens: 64_000, anchor: { kind: 'loaded', key: 'turn:1' } },
      { turn: 2, prompt: 'b', response: '', user: true, inherited: false, compacted: false, anchor: { kind: 'loaded', key: 'turn:2' } },
      { turn: 3, prompt: 'c', response: '', user: true, inherited: false, compacted: false, contextTokens: 12_000, anchor: { kind: 'loaded', key: 'turn:3' } },
    ]
    const view = render(
      <TurnNavigator items={measured} activeTurn={1} busyTurn={null} onNavigate={vi.fn()} contextWindow={128_000} t={t} />,
    )
    fireEvent.pointerMove(await view.findByRole('button', { name: '跳转到第 1 轮' }))
    expect(view.getByRole('tooltip').textContent).toContain('上下文 50%')
    // No sample for the turn (a turn before any usage reported) and no capacity
    // both fold to the reading's absence, not a placeholder.
    fireEvent.pointerMove(view.getByRole('button', { name: '跳转到第 2 轮' }))
    expect(view.getByRole('tooltip').textContent).not.toContain('上下文')
    await act(async () => { view.rerender(
      <TurnNavigator items={measured} activeTurn={1} busyTurn={null} onNavigate={vi.fn()} t={t} />,
    ) })
    fireEvent.pointerMove(view.getByRole('button', { name: '跳转到第 3 轮' }))
    expect(view.getByRole('tooltip').textContent).not.toContain('上下文')
  })

  it('drops continuation marks without moving the human turns off their slots', async () => {
    installTurnNavigatorObserver()
    const ref = createRef<TurnNavigatorHandle>()
    const mixed: readonly TurnRailItem[] = [
      { turn: 1, prompt: 'opened by a human', response: '', user: true, inherited: false, compacted: false, anchor: { kind: 'loaded', key: 'turn:1' } },
      { turn: 2, prompt: '', response: 'continuation round', user: false, inherited: false, compacted: false, anchor: { kind: 'loaded', key: 'turn:2' } },
      { turn: 3, prompt: 'steered by a human', response: '', user: true, inherited: false, compacted: false, anchor: { kind: 'loaded', key: 'turn:3' } },
    ]
    const view = render(<TurnNavigator ref={ref} items={mixed} activeTurn={1} busyTurn={null} onNavigate={vi.fn()} t={t} />)
    const toggle = await view.findByRole('button', { name: '只显示带用户输入的轮次' })
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
    expect(view.getByRole('button', { name: '跳转到第 2 轮' })).toBeTruthy()

    fireEvent.click(toggle)
    expect(view.queryByRole('button', { name: '跳转到第 2 轮' })).toBeNull()
    expect(view.getByRole('button', { name: '跳转到第 1 轮' })).toBeTruthy()
    expect(view.getByRole('button', { name: '跳转到第 3 轮' })).toBeTruthy()
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(toggle.getAttribute('aria-label')).toBe('显示全部轮次')
    expect(localStorage.getItem('dsh.turn-navigation.user-only')).toBe('1')

    // The turn the reader is standing on keeps its mark even without human input.
    await act(async () => { view.rerender(
      <TurnNavigator ref={ref} items={mixed} activeTurn={2} busyTurn={null} onNavigate={vi.fn()} t={t} />,
    ) })
    expect(view.getByRole('button', { name: '跳转到第 2 轮' })).toBeTruthy()

    fireEvent.click(toggle)
    expect(view.getByRole('button', { name: '跳转到第 2 轮' })).toBeTruthy()
    expect(localStorage.getItem('dsh.turn-navigation.user-only')).toBe('0')
  })

  it('keeps every slot addressable while the filter hides continuation marks', async () => {
    installTurnNavigatorObserver()
    const ref = createRef<TurnNavigatorHandle>()
    const view = render(<TurnNavigator ref={ref} items={items} activeTurn={1} busyTurn={null} onNavigate={vi.fn()} t={t} />)
    const toggle = await view.findByRole('button', { name: '只显示带用户输入的轮次' })
    fireEvent.click(toggle)
    // Turn 500 is a continuation turn (every third turn is human): its mark is
    // gone, yet its ladder slot is unchanged, so the rail still centers there.
    expect(view.queryByRole('button', { name: '跳转到第 500 轮' })).toBeNull()
    const scroller = view.getByRole('navigation').firstElementChild as HTMLElement
    await act(async () => { ref.current?.scrollToTurn(500) })
    expect(scroller.scrollTop).toBe(4_846)
  })

  it('draws the fork boundary on the first own turn and keeps it while filtering', async () => {
    installTurnNavigatorObserver()
    localStorage.setItem('dsh.turn-navigation.user-only', '1')
    const mixed: readonly TurnRailItem[] = [
      { turn: 1, prompt: 'inherited ask', response: '', user: true, inherited: true, compacted: false, anchor: { kind: 'loaded', key: 'turn:1' } },
      { turn: 2, prompt: '', response: 'inherited round', user: false, inherited: true, compacted: false, anchor: { kind: 'loaded', key: 'turn:2' } },
      { turn: 3, prompt: '', response: 'own round', user: false, inherited: false, compacted: false, anchor: { kind: 'loaded', key: 'turn:3' } },
      { turn: 4, prompt: 'own ask', response: '', user: true, inherited: false, compacted: false, anchor: { kind: 'loaded', key: 'turn:4' } },
    ]
    const view = render(<TurnNavigator items={mixed} activeTurn={4} busyTurn={null} onNavigate={vi.fn()} t={t} />)
    const boundary = await view.findByRole('button', { name: '跳转到第 3 轮' })
    expect(boundary.getAttribute('data-fork-boundary')).toBe('')
    expect(view.getByRole('button', { name: '跳转到第 1 轮' }).getAttribute('data-fork-boundary')).toBeNull()
    // Turn 3 is a continuation round, so the filter would drop its tick — the
    // boundary keeps it painted, because the separator lives on that slot.
    expect(view.queryByRole('button', { name: '跳转到第 2 轮' })).toBeNull()
    expect(view.getByRole('button', { name: '跳转到第 3 轮' })).toBeTruthy()
    localStorage.clear()
  })

  it('keeps active marks inside the safe band still and centers only after crossing either edge', async () => {
    installTurnNavigatorObserver(288)
    const props = { items, activeTurn: 50, busyTurn: null, onNavigate: vi.fn(), t }
    const view = render(<TurnNavigator {...props} />)
    await view.findByRole('button', { name: '跳转到第 50 轮' })
    const scroller = view.getByRole('navigation').firstElementChild as HTMLElement
    const scrollTo = vi.spyOn(scroller, 'scrollTo')
    Object.defineProperty(scroller, 'scrollHeight', { get: () => { throw new Error('scroll extent read') } })
    Object.defineProperty(scroller, 'clientHeight', { get: () => { throw new Error('viewport height read') } })
    vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => { throw new Error('synchronous rect read') })
    expect(scroller.scrollTop).toBe(352)

    for (const activeTurn of [38, 62]) {
      await act(async () => { view.rerender(<TurnNavigator {...props} activeTurn={activeTurn} />) })
      expect(scroller.scrollTop).toBe(352)
    }
    expect(scrollTo).not.toHaveBeenCalled()

    await act(async () => { view.rerender(<TurnNavigator {...props} activeTurn={63} />) })
    expect(scroller.scrollTop).toBe(482)
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 482 }))
    scrollTo.mockClear()

    await act(async () => { view.rerender(<TurnNavigator {...props} activeTurn={51} />) })
    expect(scroller.scrollTop).toBe(482)
    expect(scrollTo).not.toHaveBeenCalled()

    await act(async () => { view.rerender(<TurnNavigator {...props} activeTurn={50} />) })
    expect(scroller.scrollTop).toBe(352)
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 352 }))
  })

  it('does not let scroll-induced pointer entry replace a hover or focused preview', async () => {
    installTurnNavigatorObserver()
    const view = render(<TurnNavigator items={items} activeTurn={1} busyTurn={null} onNavigate={vi.fn()} t={t} />)
    const twentieth = await view.findByRole('button', { name: '跳转到第 20 轮' })
    const nav = view.getByRole('navigation')
    const scroller = nav.firstElementChild as HTMLElement
    vi.spyOn(scroller, 'getBoundingClientRect').mockImplementation(() => { throw new Error('synchronous rect read') })
    fireEvent.pointerEnter(nav)
    fireEvent.pointerEnter(twentieth)
    fireEvent.pointerMove(twentieth)
    expect(view.getByRole('tooltip').textContent).toBe('第 20 轮prompt 20')

    scroller.scrollTop = 100
    fireEvent.scroll(scroller)
    fireEvent.pointerEnter(view.getByRole('button', { name: '跳转到第 30 轮' }))
    expect(view.getByRole('tooltip').textContent).toBe('第 20 轮prompt 20')

    const focused = view.getByRole('button', { name: '跳转到第 21 轮' })
    act(() => { focused.focus() })
    const previewId = view.getByRole('tooltip').id
    scroller.scrollTop = 600
    fireEvent.scroll(scroller)
    const underPointer = view.getByRole('button', { name: '跳转到第 70 轮' })
    fireEvent.pointerEnter(underPointer)
    expect(document.activeElement).toBe(focused)
    expect(view.getByRole('tooltip').textContent).toBe('第 21 轮prompt 21')
    expect(focused.getAttribute('aria-describedby')).toBe(previewId)

    fireEvent.pointerMove(underPointer)
    expect(view.getByRole('tooltip').textContent).toBe('第 70 轮prompt 70')
    expect(underPointer.getAttribute('aria-describedby')).toBe(previewId)
  })
})
