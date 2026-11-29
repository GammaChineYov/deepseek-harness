/**
 * Moved-tree repair: an addressed file that no longer exists is served from
 * the one configured root holding the same trailing `<parent>/<name>`. Two
 * trees holding it, or none, keep the honest `not-found`.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { openWorkspace, failureOf, signal, type Harness } from './harness.ts'

let harness: Harness | undefined
afterEach(async () => {
  await harness?.dispose()
  harness = undefined
})

/** Write one file under a directory tree, creating parents. */
async function put(path: string, content: string): Promise<void> {
  await mkdir(join(path, '..'), { recursive: true })
  await writeFile(path, content, 'utf8')
}

describe('workspaceFiles relocation', () => {
  it('serves a moved file from the one configured tree holding its trailing path', async () => {
    harness = await openWorkspace('workspace-files-relocation-')
    const store = join(harness.outside, 'store')
    const moved = join(store, '对标', '慕狮王', '工作', 'Step4.jpg')
    await put(moved, 'image-bytes')
    const endpoint = harness.endpoint({ relocationRoots: [store] })
    const missing = join(harness.workspace, '对标', '慕狮王', '工作', 'Step4.jpg')

    expect(await endpoint.stat(harness.scope, missing, signal())).toMatchObject({ absolutePath: moved })
    const read = await endpoint.readBytes(harness.scope, missing, {}, signal())
    expect(new TextDecoder().decode(read.data)).toBe('image-bytes')
  })

  it('keeps the miss when two trees hold the same trailing path', async () => {
    harness = await openWorkspace('workspace-files-relocation-ambiguous-')
    const first = join(harness.outside, 'one')
    const second = join(harness.outside, 'two')
    await put(join(first, '工作', 'a.jpg'), 'one')
    await put(join(second, '工作', 'a.jpg'), 'two')
    const endpoint = harness.endpoint({ relocationRoots: [first, second] })
    const missing = join(harness.workspace, '工作', 'a.jpg')

    expect(await failureOf(endpoint.stat(harness.scope, missing, signal())))
      .toMatchObject({ code: 'workspace-file/not-found' })
  })

  it('matches the parent segment too, never a bare file name', async () => {
    harness = await openWorkspace('workspace-files-relocation-parent-')
    const store = join(harness.outside, 'store')
    await put(join(store, '别处', 'a.jpg'), 'wrong-parent')
    const endpoint = harness.endpoint({ relocationRoots: [store] })

    expect(await failureOf(endpoint.stat(harness.scope, join(harness.workspace, '工作', 'a.jpg'), signal())))
      .toMatchObject({ code: 'workspace-file/not-found' })
  })

  it('leaves misses alone when no root is configured', async () => {
    harness = await openWorkspace('workspace-files-relocation-off-')
    const endpoint = harness.endpoint()
    expect(await failureOf(endpoint.stat(harness.scope, join(harness.workspace, '工作', 'a.jpg'), signal())))
      .toMatchObject({ code: 'workspace-file/not-found' })
  })
})
