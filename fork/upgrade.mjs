// Run at the fork root. Only committed topics are replayed, never the index.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

function git(...args) {
  if (process.env.HTTPS_PROXY && (args.includes('ls-remote') || args[0] === 'fetch')) {
    args.unshift('--config-env=http.proxy=HTTPS_PROXY')
  }
  return execFileSync('git', args, {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 16 * 1024 * 1024,
  }).trimEnd()
}

function refs(...args) {
  return new Map(git(...args).split('\n').filter(Boolean).map(line => {
    const [sha, ref] = line.split('\t')
    return [ref, sha]
  }))
}

function upgrade() {
  const head = git('rev-parse', 'HEAD')
  const branch = git('branch', '--show-current')
  const version = JSON.parse(git('show', head + ':package.json')).version
  if (branch !== 'upgrade/' + version + '-local') {
    throw new Error('请在当前已发布的 upgrade/<版本>-local 分支运行。')
  }
  if (git('status', '--porcelain')) {
    console.warn('仅使用 HEAD。未提交和未跟踪的文件会留在原目录。')
  }
  const published = refs('ls-remote', '--heads', 'fork', 'refs/heads/upgrade/*-local')
  if (published.get('refs/heads/' + branch) !== head) {
    throw new Error('当前 HEAD 与 fork 上的同名分支不一致，请先核对未发布或他人提交。')
  }
  git('fetch', '--no-tags', 'origin', 'refs/heads/master:refs/remotes/origin/master')
  const master = git('rev-parse', 'refs/remotes/origin/master')
  const tags = refs('-c', 'versionsort.suffix=-alpha.', '-c', 'versionsort.suffix=-beta.',
    '-c', 'versionsort.suffix=-rc.', '-c', 'versionsort.suffix=',
    'ls-remote', '--sort=-v:refname', '--tags', 'origin', 'refs/tags/dsh-v*')
  const commit = ref => tags.get(ref + '^{}') ?? tags.get(ref)
  const base = git('merge-base', '--all', head, master)
  if (commit('refs/tags/dsh-v' + version) !== base) {
    throw new Error('共同祖先与官方版本标签不符，请核实基线，避免把上游提交当成定制。')
  }
  const range = base + '..' + head
  const commits = git('log', '--reverse', '--format=%H %s', range).split('\n')
  if (git('rev-list', '--merges', range) || commits.some(line => !/^[a-f0-9]+ fork\([a-z0-9-]+\): .+/.test(line))) {
    throw new Error('仅接受线性 fork(主题): 说明 的提交，请检查 git log ' + range)
  }
  console.log('来源', branch, head, '\n基线', base, '\n' + commits.join('\n'))

  // Use official ancestry and peeled tags. A local tag, a release branch or
  // an unreleased package version alone cannot nominate an upgrade target.
  const reachable = new Set(git('rev-list', master).split('\n'))
  let target
  for (const ref of tags.keys()) {
    if (!/^refs\/tags\/dsh-v\d+\.\d+\.\d+(-(alpha|beta|rc)\.\d+)?$/.test(ref)) continue
    const next = ref.slice('refs/tags/dsh-v'.length)
    if (next === version) break
    const sha = commit(ref)
    if (!reachable.has(sha)) continue
    if (published.has('refs/heads/upgrade/' + next + '-local')) {
      throw new Error('fork 已有更新的版本线 ' + next + '，请从该版本继续。')
    }
    target ??= { sha, next }
  }
  if (!target) {
    console.log('已是最新官方发布版，无需新建分支。')
    return
  }
  const { sha, next } = target
  if (git('merge-base', base, sha) !== base) {
    throw new Error('目标版本不包含原基线，请先检查官方分叉 ' + base + '...' + sha)
  }
  if (JSON.parse(git('show', sha + ':package.json')).version !== next) {
    throw new Error('官方标签和包版本不匹配，请检查 ' + sha)
  }
  const dir = resolve(git('rev-parse', '--show-toplevel'), '..', 'dsh-' + next)
  const candidate = 'upgrade/' + next + '-local'
  if (git('branch', '--list', candidate)) {
    throw new Error('已有候选 ' + candidate + '，请用 git worktree list 查看进度。')
  }
  console.log('目标', candidate, sha, '\n候选目录', dir)
  git('worktree', 'add', '-b', candidate, dir, sha)
  console.log('对账命令（在候选目录执行）\ngit range-diff ' + range + ' ' + sha + '..HEAD')
  try {
    git('-C', dir, 'cherry-pick', ...commits.map(line => line.split(' ')[0]))
  } catch (error) {
    console.error('重放中断，原分支未变。请在候选目录运行 git status，按 FORK.md 处理冲突或空提交。')
    throw error
  }
  console.log(git('-C', dir, 'range-diff', '--no-color', range, sha + '..HEAD'))
  console.log('已准备候选，尚未验证、发布或切换运行目录。请按 FORK.md 验收。')
}

try {
  upgrade()
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
