/**
 * Fork patch 2026-12-08: the thought-branch plugin drops a reasoning block by
 * replacing an assistant message, and that replacement cites the single surface
 * node it shadows. Appends still reject source-event citations on assistant
 * messages, which embed their provider stream instead.
 */
import { describe, expect, it } from 'vitest'
import type { SessionEvent } from '@deepseek-ai/dsh-session'
import { SessionSeq, foldSurface } from '@deepseek-ai/dsh-session'
import { createMessage, createUserMessage } from '@deepseek-ai/dsh-llm'

const seq = (n: number) => SessionSeq(n)

function userAppend(at: number): SessionEvent {
  return {
    type: 'user/message',
    seq: seq(at),
    time: at,
    data: { message: createUserMessage({ content: [{ type: 'text', text: `u${at}` }], source: { kind: 'user' } }) },
    surfaceOp: 'append',
  } as unknown as SessionEvent
}

function assistantReplace(at: number, start: number, end: number, sources: number[]): SessionEvent {
  return {
    type: 'assistant/message',
    seq: seq(at),
    time: at,
    data: {
      turn: 1,
      step: 1,
      message: createMessage({
        role: 'assistant',
        content: [{ type: 'text', text: 'dropped thinking' }],
        source: { kind: 'model', provider: 'mock', model: 'mock' },
      }),
      stream: [],
    },
    surfaceOp: { op: 'replace', startSeq: seq(start), endSeq: seq(end) },
    sourceEventSeqs: sources.map(seq),
  } as unknown as SessionEvent
}

describe('assistant replace citations (fork patch)', () => {
  it('accepts an assistant replacement that cites the node it shadows', () => {
    expect(() => foldSurface([userAppend(0), assistantReplace(1, 0, 0, [0])])).not.toThrow()
  })

  it('still rejects sourceEventSeqs on an appended assistant message', () => {
    const appended = { ...assistantReplace(0, 0, 0, [0]), surfaceOp: 'append' } as unknown as SessionEvent
    expect(() => foldSurface([appended])).toThrow(/embeds its source stream/)
  })
})
