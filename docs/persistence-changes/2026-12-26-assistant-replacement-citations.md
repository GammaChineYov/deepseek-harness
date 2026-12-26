---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-26-assistant-replacement-citations

English | [中文](2026-12-26-assistant-replacement-citations.zh.md)

## Summary

An `assistant/message` replacement cites the surface nodes it shadows in `sourceEventSeqs`. An append still carries only its embedded provider stream.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

Existing V4 appends keep their meaning. The fork already reads and writes replacements with citations. Readers that forbid all assistant citations explicitly reject these replacements during surface validation. A rewrite of one assistant message preserves the original turn, step and tool calls, so replay cannot start another tool call. Stored generations and the header version stay unchanged.

<a id="verification"></a>
## Verification

Compared the upstream and fork surface validators on ordinary appends, cited appends and cited replacements. The Session Store, native V4 restore, upload and client transport tests passed, including rejection of incomplete citations and a closed-step replacement round trip.

<a id="dev-note"></a>
## Dev Note

None.
