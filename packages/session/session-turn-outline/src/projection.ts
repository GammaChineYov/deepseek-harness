/**
 * The `turnOutline` projection unit: a pure fold of `turn/start` boundaries,
 * first human prompts, and final assistant responses into the whole-log turn
 * outline the chat rail renders for turns outside a client's paged event
 * window.
 *
 * `turn/start` — not the prompt `user/message` — anchors each entry because
 * its seq is the load-through target for a jump: the loop logs `turn/start`
 * before the turn's prompt and steps, so a window paged back through that seq
 * contains the whole turn. Previews mirror the rail's loaded-turn previews
 * (space-joined text blocks, collapsed whitespace, an ellipsis when clipped)
 * with budgets sized to the rail card's clamps — one prompt line, up to three
 * response lines — so a turn shows the same words before and after its events
 * load. The response commits at `turn/end` from a draft of the newest
 * text-bearing assistant message; draft-only applies keep the `turns` array's
 * identity, so the identity-gated change feed pushes at most three times per
 * turn (boundary, prompt, response). Each entry also carries `user`: whether a
 * human-sourced `user/message` landed in the turn, so a client can separate the
 * turns a person opened from the agent's continuation rounds without relying on
 * a non-empty text preview.
 *
 * @module @deepseek-ai/dsh-session-turn-outline/projection
 */

import { z } from 'zod'
import { lastAssistantStreamChunk } from '@deepseek-ai/dsh-llm'
import type { ZodType } from 'zod'
import { SessionSeq, type SessionEvent } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import type { TurnOutlineEntry, TurnOutlineState } from './types.ts'

/** Prompt budget: one rail-card line (13px over ~276px), ASCII worst case included. */
const PROMPT_PREVIEW_LIMIT = 50
/** Response budget: three rail-card lines (12px over ~276px). */
const RESPONSE_PREVIEW_LIMIT = 120

type MessageContent = SessionEvent<'user/message'>['data']['content']

/** Space-join text blocks, collapse whitespace, and cap at `limit` with a trailing ellipsis when clipped. */
function preview(content: MessageContent, limit: number): string {
  let text = ''
  let unread = false
  for (const block of content) {
    if (block.type !== 'text') continue
    if (text.length >= limit * 2) {
      unread = true
      break
    }
    // Per-block bound: the fold runs on every message event, so a single
    // multi-megabyte block must not be concatenated (and regex-normalized)
    // whole for a preview this short.
    const clipped = block.text.length > limit * 2
    const chunk = clipped ? block.text.slice(0, limit * 2) : block.text
    text += text === '' ? chunk : ` ${chunk}`
    if (clipped) {
      unread = true
      break
    }
  }
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length > limit - 1) return `${normalized.slice(0, limit - 1).trimEnd()}…`
  return unread ? `${normalized}…` : normalized
}

const turnOutlineEntriesSchema: ZodType<readonly TurnOutlineEntry[]> = z.array(z.object({
  turn: z.number().int().nonnegative(),
  seq: z.number().int().nonnegative().transform(SessionSeq),
  prompt: z.string().max(PROMPT_PREVIEW_LIMIT),
  response: z.string().max(RESPONSE_PREVIEW_LIMIT),
  user: z.boolean(),
  inherited: z.boolean(),
  compacted: z.boolean(),
  contextTokens: z.number().int().nonnegative().optional(),
}).strict()).superRefine((turns, context) => {
  let previous = -1
  for (const entry of turns) {
    if (entry.turn <= previous) {
      context.addIssue({ code: 'custom', message: 'turn outline entries must be strictly increasing by turn' })
      return
    }
    previous = entry.turn
  }
})

const turnOutlineStateSchema: ZodType<TurnOutlineState> = z.object({
  turns: turnOutlineEntriesSchema,
  draft: z.string().max(RESPONSE_PREVIEW_LIMIT),
  /** Prompt-side context of the newest settled assistant message of the open turn. */
  draftContextTokens: z.number().int().nonnegative().optional(),
}).strict()

const EMPTY_OUTLINE: TurnOutlineState = { turns: [], draft: '' }

/** The `turnOutline` unit registered on `ctx.sessionProjections` (exported for the unit spec). */
export const turnOutlineProjectionDefinition = {
  key: 'turnOutline',
  stateVersion: 7,
  stateSchema: turnOutlineStateSchema,
  init: () => EMPTY_OUTLINE,
  apply: (state, event) => {
    // Every uninteresting event returns the same reference (Object.is gates
    // the drive), and draft-only changes keep `turns` identity (the raw-view
    // identity gate then keeps the change feed quiet).
    switch (event.type) {
      case 'turn/start': {
        const last = state.turns.at(-1)
        // Order guard: a boundary that does not advance the turn number keeps
        // the outline sorted, and a retried turn's previews land on the
        // standing entry.
        if (last !== undefined && event.data.turn <= last.turn) return state
        return {
          turns: [...state.turns, {
            turn: event.data.turn, seq: event.seq, prompt: '', response: '', user: false,
            inherited: false, compacted: false,
          }],
          draft: '',
        }
      }
      case 'user/message': {
        // Official compaction lands a `compact-checkpoint` replacement message
        // inside the turn it compressed; that marker — not every
        // `compaction/end` — is what the rail draws. Alternative engines log
        // the same lifecycle events with their own checkpoint source
        // (`spine-checkpoint`), so keying on the source keeps their per-turn
        // passes off this rail.
        // Widened to `string`: the checkpoint source kind belongs to whichever
        // compaction engine logs it, so this fold matches the stable spelling
        // without taking a dependency on that engine's event augmentation.
        const sourceKind: string = event.data.source.kind
        if (sourceKind === 'compact-checkpoint') {
          const last = state.turns.at(-1)
          if (last === undefined || last.compacted) return state
          return { ...state, turns: [...state.turns.slice(0, -1), { ...last, compacted: true }] }
        }
        // Only the newest turn can still be waiting for its opening human
        // prompt; later human messages in the same turn (steering) keep the
        // first preview. The `user` flag still commits on the first human
        // message even when it carries no text (an attachment-only prompt), so
        // a rail can color that turn without inventing a preview.
        if (event.data.source.kind !== 'user') return state
        const last = state.turns.at(-1)
        if (last === undefined) return state
        const prompt = last.prompt !== '' ? last.prompt : preview(event.data.content, PROMPT_PREVIEW_LIMIT)
        if (last.user && prompt === last.prompt) return state
        return { turns: [...state.turns.slice(0, -1), { ...last, prompt, user: true }], draft: state.draft }
      }
      case 'session/end-seed': {
        // A tagged seed marker cuts the log into an inherited prefix and the
        // work this Session did itself. Rewriting the entries the marker covers
        // (the ones already folded) is a one-time per marker, and later markers
        // — a fork of a fork — simply extend the prefix.
        if (event.data.inherited !== true) return state
        if (state.turns.every(entry => entry.inherited)) return state
        return { ...state, turns: state.turns.map(entry => ({ ...entry, inherited: true })) }
      }
      case 'assistant/message': {
        // Newest text-bearing message wins; the buffer commits at turn/end, and
        // so does the prompt size its request reported. Both stay off the wire
        // view until then, so a stream of steps still pushes once per turn.
        const draft = preview(event.data.message.content, RESPONSE_PREVIEW_LIMIT)
        const usage = event.data.usage
          ?? (event.data.stream === undefined ? undefined : lastAssistantStreamChunk(event.data.stream, 'usage')?.usage)
        const contextTokens = usage === undefined
          ? undefined
          : usage.inputTokens + (usage.cacheReadTokens ?? 0) + (usage.cacheWriteTokens ?? 0)
        const tokensChanged = contextTokens !== undefined && contextTokens !== state.draftContextTokens
        if ((draft === '' || draft === state.draft) && !tokensChanged) return state
        return {
          turns: state.turns,
          draft: draft === '' ? state.draft : draft,
          ...contextTokens === undefined ? {} : { draftContextTokens: contextTokens },
        }
      }
      case 'turn/end': {
        const last = state.turns.at(-1)
        const response = state.draft
        const contextTokens = state.draftContextTokens
        if (last === undefined) return { turns: state.turns, draft: '' }
        const responseChanged = response !== '' && last.response !== response
        const tokensChanged = contextTokens !== undefined && last.contextTokens !== contextTokens
        if (!responseChanged && !tokensChanged) return { turns: state.turns, draft: '' }
        return {
          turns: [...state.turns.slice(0, -1), {
            ...last,
            ...responseChanged ? { response } : {},
            ...tokensChanged ? { contextTokens } : {},
          }],
          draft: '',
        }
      }
      default:
        return state
    }
  },
  wire: {
    viewSchema: turnOutlineEntriesSchema,
    view: state => state.turns,
    summary: false,
  },
} satisfies ProjectionDefinition<'turnOutline', TurnOutlineState>
