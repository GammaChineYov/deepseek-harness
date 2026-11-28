/**
 * Pure types of the turn-outline domain: the ONE home of the `turnOutline`
 * projection-key declaration, free of this package's host-side value imports
 * (zod, the projection definition). Host consumers import `./types`; client
 * aggregates import `./client`, which re-exports this module.
 *
 * @module @deepseek-ai/dsh-session-turn-outline/types
 */

import type { SessionSeq } from '@deepseek-ai/dsh-session/types'
import type { SessionProjectionSummaryExcluded } from '@deepseek-ai/dsh-session-projection/types'

export {}

/** One started turn's outline facts, independent of what a client has paged in. */
export interface TurnOutlineEntry {
  /** Host-assigned turn number (the `turn/start` payload). */
  readonly turn: number
  /** The turn's `turn/start` event seq — paging a window back through this seq loads the whole turn. */
  readonly seq: SessionSeq
  /** Bounded first-human-prompt preview (one rail-card line); `''` until an eligible prompt lands. */
  readonly prompt: string
  /**
   * Whether a human-sourced `user/message` landed in this turn — the fact a
   * rail colors a turn by, independent of the text preview (an attachment-only
   * prompt keeps `prompt` `''` but still counts as user input).
   */
  readonly user: boolean
  /** Bounded final-response preview (up to three rail-card lines); `''` until the turn ends with assistant text. */
  readonly response: string
  /**
   * Whether the turn lies in the inherited prefix a seeded (forked) Session
   * copied — everything before the latest `session/end-seed { inherited: true }`
   * marker. Clients draw the fork boundary between this prefix and the work the
   * Session did itself.
   */
  readonly inherited: boolean
  /**
   * Prompt-side context of the turn's newest settled request (input plus cache
   * traffic, no output), from the provider's own usage sample. `undefined`
   * until a request reports one, which keeps a turn without usage free of the
   * field on the wire.
   */
  readonly contextTokens?: number | undefined
  /**
   * Prompt-side context of the first request that ran after this turn's
   * compaction — the size the ladder dropped to. Absent when the turn had no
   * compaction, or when nothing followed it before the turn ended.
   */
  readonly compactedTokens?: number | undefined
  /**
   * Whether the OFFICIAL compaction completed inside this turn — the rail draws
   * its compression divider here. Keyed on the `compact-checkpoint` replacement
   * message, so an alternative engine's own in-place passes (which log the same
   * `compaction/*` lifecycle under another checkpoint source) do not mark it.
   */
  readonly compacted: boolean
}

/**
 * Fold state: the served entries plus the open turn's response draft. The
 * draft buffers the newest text-bearing assistant message until `turn/end`
 * commits it, and the wire view projects only `turns` — draft-only applies
 * keep that array's identity, so the change feed stays quiet between turn
 * boundaries.
 */
export interface TurnOutlineState {
  /** Started turns in ascending turn order. */
  readonly turns: readonly TurnOutlineEntry[]
  /** Newest text-bearing assistant preview of the open turn; `''` outside one. */
  readonly draft: string
  /** Prompt-side context of the newest settled assistant message of the open turn. */
  readonly draftContextTokens?: number | undefined
  /** The open turn logged an official compaction checkpoint. */
  readonly draftCompacted?: boolean | undefined
  /** Prompt size of the first request after that checkpoint. */
  readonly draftCompactedTokens?: number | undefined
}

declare module '@deepseek-ai/dsh-session-projection/types' {
  interface SessionProjectionMap {
    /**
     * Every started turn with its `turn/start` seq and bounded previews,
     * strictly increasing by turn; see {@link TurnOutlineEntry}. Excluded from
     * Session summary payloads: the outline grows with the whole log and no
     * list row renders it.
     */
    turnOutline: SessionProjectionSummaryExcluded<readonly TurnOutlineEntry[]>
  }
}
