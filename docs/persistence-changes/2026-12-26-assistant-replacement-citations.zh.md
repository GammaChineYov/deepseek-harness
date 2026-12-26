---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-26-assistant-replacement-citations

[English](2026-12-26-assistant-replacement-citations.md) | 中文

## 概述

`assistant/message` 替换事件用 `sourceEventSeqs` 引用被替换的节点。追加事件仍只携带内嵌的提供方流。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-12-26-assistant-replacement-citations
baseline: false
changes:
  - root: "SessionEventEnvelope"
    previous: "2026-09-11-initial"
    after: "cd831c1f146c6e8ab2b99c8767661aa228e4a1ac90a3449ba8dcabceffe0dd17"
    decision: same-version
  - root: "event:assistant/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "1fe640ff23b6c2931ccd587ddfe4a2e0e8795b894fa2411d13977dc3705fec7e"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

已有 V4 追加事件的含义保持不变。此前的 fork 已支持读写带引用的替换事件。禁止所有 assistant 引用的读取器会在校验时明确拒绝这类替换。改写单条 assistant 消息保留原回合、步骤和工具调用，因此重放不会再次发起工具调用。已存储的会话代次和头部版本保持不变。

<a id="verification"></a>
## 验证

对比了上游和 fork 对普通追加、带引用的追加及带引用的替换的校验结果。会话存储、V4 原生恢复、日志上传和客户端传输测试均通过，覆盖缺少引用时拒绝以及步骤结束后替换再重新载入。

<a id="dev-note"></a>
## 开发备注

无。
