# DSH fork 开发与升级

在已发布的 `upgrade/<版本>-local` 分支根目录执行以下命令。只需 Git 和 Node。脚本会显示官方基线、要保留的提交和候选目录。

```sh
node fork/upgrade.mjs
```

脚本只读取当前 HEAD 上的定制。它检查同名远端分支，从官方 master 可达的发布标签中选最高版本（含 alpha、beta 和 rc），在同级目录新建工作树并逐项重放。已是最新时直接结束。当前目录、暂存区和未跟踪文件不参与重放。脚本不推送、不启动程序。它在网络请求时优先使用环境变量 `HTTPS_PROXY`。

## 从哪条线开始

- `origin` 指向 `deepseek-ai/deepseek-harness`，只读。`fork` 指向自己的仓库。全新克隆用 `git clone -o fork -b upgrade/<版本>-local <自己的仓库地址>`，进入仓库后执行 `git remote add origin https://github.com/deepseek-ai/deepseek-harness.git`。
- 在 fork 的 `upgrade/*-local` 中选已验证发布的最高版本。首次采用本规范的是 `upgrade/0.4.0-alpha.2-local`。不要从默认 `master`、最后活动时间或其他机器的目录名推断当前版本。
- 版本号来自官方标签，基线是该标签的提交。用 `git log --reverse --oneline origin/master..HEAD` 查看定制，用 `git diff --stat origin/master...HEAD` 查看净变化。先更新官方引用，离线时使用上次确认的基线 SHA。

## 增加一项定制

能用 profile 配置或独立插件解决的功能留在仓外。必须改内核时，从当前版本线开短分支，代码、调用方、回归测试和必要的兼容记录一起交付。在版本线上用 `git merge --squash <短分支>` 后提交为 `fork(小写英文主题): 说明`。同一功能的开发过程在发布前合并为一项，已发布的修正只能追加。不要合入上游 merge、个人交接记录、机器路径、密钥或编译产物。

| 主题 | 应保留的行为 | 从哪里验证 |
| --- | --- | --- |
| `attachments` | 输入内容不变时，增删附件也刷新候选。只传有序 ID 和种类 | `draft-attachment-retention.client.spec.ts` |
| `assistant-replace` | 追加不能引用来源。替换需引用被覆盖的消息，重开后保留步骤和工具调用 | `canonical-envelopes.spec.ts`、`relationships.spec.ts`、`upload.spec.ts` |
| `maintenance` | 维护本文件和升级脚本 | 已发布分支运行应准确报出基线，再次执行不会覆盖已有候选 |

新增主题时在本表写明验收点。迁移到 0.4 时官方拆分了输入引擎和菜单，定制跟随引擎移动。旧版混合了其他项目的交接文档，保留在原分支。这样每次只需判断尚有价值的功能。

## 重放停下时

在**候选目录**执行 `git status` 和 `git show CHERRY_PICK_HEAD`，只处理当前主题。新路径以最新官方代码为准，保留原测试意图。用 `git add -- <处理过的路径>` 和 `git cherry-pick --continue` 续跑。未安装依赖时先用目标版本要求的 Node 和 pnpm，执行 `pnpm install --frozen-lockfile`。

- 遇到空提交，或怀疑上游已经提供同一行为，先让等价测试在纯官方代码上通过。确实冗余才用 `git cherry-pick --skip`。移除有持久化数据的功能还需验证已保存记录照常可读。
- 持久化目录或 schema 发生冲突，先按[记录流程](docs/cookbook/reviewing-persistence-type-changes.md)核对前序记录和读写兼容性，保留已定稿的代次。依次执行 `pnpm run gen-persistence-catalog`、`pnpm run verify-persistence-formats --write`、`pnpm run gen-cordis-catalog` 重建派生文件，复查生成差异。不要整批选择冲突的一侧。
- 不能判断时用 `git cherry-pick --abort` 中止当前序列。用 `git worktree list` 找回候选。中止后候选分支仍在，确认无未保存内容后才能移除该工作树并清理未发布的候选分支。原运行目录继续使用旧版。
- 脚本拒绝分叉、来源不一致或混合历史时，先对比两端 SHA。若确实要从旧式分支迁入，另从官方标签建工作树，按功能挑选净改动和测试，逐项提交。直接重放全部历史会把旧合并的冲突修复和过期功能一起带回来。

## 验收、发布和回退

按脚本打印的 `git range-diff` 对账。每个变化或消失的主题都要能解释原因。在候选目录逐条执行，遇错停下。先按根目录 `package.json` 核对 Node 和 pnpm 版本。Windows 的 Computer Use 组件要求支持 C# 14 的编译器，安装 .NET 10 SDK 可以满足要求。

```sh
pnpm install --frozen-lockfile
pnpm run test draft-attachment-retention.client.spec.ts canonical-envelopes.spec.ts relationships.spec.ts packages/session/session-log-deepseek/tests/upload.spec.ts
pnpm run verify-persistence-changes
pnpm run typecheck
pnpm run lint
pnpm run build
git status --short --branch
```

检查各主题测试确实被选中。按本次改动补相邻测试，文档改动运行 `pnpm run doc-sync`。在隔离的 DSH_HOME 中通过 `dsh web` 验证登录、页面版本、静态入口及启用的扩展。确认没有真实会话或服务与候选共用数据。不能把编译通过当作已上线。

确认差异和验收结果后才在候选目录执行 `git push -u fork HEAD`。用 `git ls-remote fork refs/heads/upgrade/<版本>-local` 和 `git rev-parse HEAD` 比较提交。只推新版本分支，不改写旧分支。

固定路径的启动器还需切换本机。先保存本地改动、旧产物、profile 与数据备份，确认无在途任务。候选目录执行 `git switch --detach` 释放分支，原目录执行 `git switch upgrade/<版本>-local`，按锁文件装依赖并放入同一提交的已验证产物。通过原入口复验版本。失败时切回旧线、还原对应依赖与产物。Git 回退不会撤销已写入的 Session，旧读取器可能拒绝带替换引用的记录，保留新数据并在兼容版本中打开。
