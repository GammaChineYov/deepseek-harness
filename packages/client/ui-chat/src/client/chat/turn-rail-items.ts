/**
 * View-layer union of the host turn outline and the loaded rail items. The
 * conversation snapshot never carries projection values, so this merge is the
 * one place the rail's two sources meet: the `turnOutline` projection names
 * every turn of the session, and the loaded window supplies anchors and
 * richer previews for the turns it holds.
 */

import type {} from '@deepseek-ai/dsh-session-turn-outline/client'
import { SessionSeq } from '@deepseek-ai/dsh-session/types'
import type { TurnNavigationItem } from '../contract/snapshot.ts'

/** One rail mark: a loaded Turn scrolls to its row; an unloaded one pages history through its seq first. */
export interface TurnRailItem {
  readonly turn: number
  /** Bounded prompt preview (loaded window first, outline fallback). */
  readonly prompt: string
  /** Bounded response preview (loaded window first, outline fallback). */
  readonly response: string
  /** Whether the turn carries human input; agent continuation rounds are false. */
  readonly user: boolean
  /** Whether the turn lies in the inherited prefix before the fork boundary. */
  readonly inherited: boolean
  /** Whether a compaction completed inside the turn; its slot draws a divider. */
  readonly compacted: boolean
  /** Peak prompt-side context the turn ran; absent until a request reports usage. */
  readonly contextTokens?: number | undefined
  /** Prompt-side context of the first request after this turn's compaction. */
  readonly compactedTokens?: number | undefined
  /** How the rail reaches the Turn. */
  readonly anchor:
    | { readonly kind: 'loaded'; readonly key: string }
    | { readonly kind: 'unloaded'; readonly seq: SessionSeq }
}

const EMPTY_ITEMS: readonly TurnRailItem[] = []

/**
 * Structurally narrow one wire outline entry (projection values cross the
 * wire). `turn` and `seq` are the load-bearing fields — a mark cannot exist
 * or jump without them — so their damage drops the entry; the previews are
 * decorative, so a malformed one degrades to `''` and the turn stays
 * navigable by number.
 */
function outlineEntry(
  value: unknown,
): {
  turn: number
  seq: SessionSeq
  prompt: string
  response: string
  user: boolean
  inherited: boolean
  compacted: boolean
  contextTokens?: number | undefined
  compactedTokens?: number | undefined
} | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const entry = value as {
    turn?: unknown
    seq?: unknown
    prompt?: unknown
    response?: unknown
    user?: unknown
    inherited?: unknown
    compacted?: unknown
    contextTokens?: unknown
    compactedTokens?: unknown
  }
  if (typeof entry.turn !== 'number' || !Number.isSafeInteger(entry.turn) || entry.turn < 0) return undefined
  if (typeof entry.seq !== 'number' || !Number.isSafeInteger(entry.seq) || entry.seq < 0 || Object.is(entry.seq, -0)) return undefined
  return {
    turn: entry.turn,
    seq: SessionSeq(entry.seq),
    prompt: typeof entry.prompt === 'string' ? entry.prompt : '',
    response: typeof entry.response === 'string' ? entry.response : '',
    // Older outline payloads predate the flag: a non-empty prompt is the
    // closest evidence they carry, so the rail still separates user turns.
    user: typeof entry.user === 'boolean' ? entry.user : typeof entry.prompt === 'string' && entry.prompt !== '',
    // Payloads that predate the fork flag carry no boundary; the rail then
    // simply draws no separator.
    inherited: entry.inherited === true,
    // Same posture for the compaction marker: a payload without it draws none.
    compacted: entry.compacted === true,
    // Payloads that predate the meter carry no sample; the card then shows none.
    ...typeof entry.contextTokens === 'number' && Number.isSafeInteger(entry.contextTokens) && entry.contextTokens >= 0
      ? { contextTokens: entry.contextTokens }
      : {},
    ...typeof entry.compactedTokens === 'number' && Number.isSafeInteger(entry.compactedTokens) && entry.compactedTokens >= 0
      ? { compactedTokens: entry.compactedTokens }
      : {},
  }
}

/** Wire outline entries, or none when the projection is absent or malformed. */
function outlineEntries(outline: unknown): readonly unknown[] {
  return Array.isArray(outline) ? outline : EMPTY_ITEMS
}

/**
 * Merge the host outline with the loaded rail items into the full ladder.
 * A turn present in both sides keeps the loaded anchor, taking an outline
 * preview only where the window's own is empty (a mid-Turn window head, or a
 * turn whose loaded nodes carry no text); turns on one side only pass
 * through. Result ascends by turn.
 * @param loaded - loaded-window rail items (timeline order).
 * @param outline - `turnOutline` projection value, treated as wire data.
 * @returns every known turn, ascending; a stable empty array when none.
 */
export function mergeTurnRailItems(
  loaded: readonly TurnNavigationItem[],
  outline: unknown,
): readonly TurnRailItem[] {
  const byTurn = new Map<number, TurnRailItem>()
  for (const raw of outlineEntries(outline)) {
    const entry = outlineEntry(raw)
    if (entry === undefined) continue
    byTurn.set(entry.turn, {
      turn: entry.turn,
      prompt: entry.prompt,
      response: entry.response,
      user: entry.user,
      inherited: entry.inherited,
      compacted: entry.compacted,
      contextTokens: entry.contextTokens,
      compactedTokens: entry.compactedTokens,
      anchor: { kind: 'unloaded', seq: entry.seq },
    })
  }
  for (const item of loaded) {
    const preview = byTurn.get(item.turn)
    byTurn.set(item.turn, {
      turn: item.turn,
      prompt: item.prompt !== '' ? item.prompt : preview?.prompt ?? '',
      response: item.response !== '' ? item.response : preview?.response ?? '',
      // A loaded window can start mid-Turn, so its own flag is evidence only
      // when true; the outline's flag still knows the Turn was opened by a human.
      user: item.user || preview?.user === true,
      // Only the outline folds the seed marker, so it owns the inherited fact.
      inherited: preview?.inherited === true,
      // Only the outline folds the official checkpoint source: a loaded
      // transcript may also carry another engine's replacement, and the rail
      // must not read those as official compactions.
      compacted: preview?.compacted === true,
      // Only the outline folds provider usage, so it owns the sample.
      contextTokens: preview?.contextTokens,
      compactedTokens: preview?.compactedTokens,
      anchor: { kind: 'loaded', key: item.anchorKey },
    })
  }
  if (byTurn.size === 0) return EMPTY_ITEMS
  return [...byTurn.values()].sort((left, right) => left.turn - right.turn)
}
