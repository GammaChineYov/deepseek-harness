/**
 * Audio bytes streamed straight from the authenticated file route.
 *
 * An audio file is never read into the document's byte buffer: the element
 * points at `/api/file`, so playback starts as the server sends bytes instead
 * of waiting for a complete-file read. The route stays authenticated by the
 * page's own session cookie; the element therefore needs an absolute path,
 * which the document owner fills in once the file's metadata resolves.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { fileMediaUrl } from '@deepseek-ai/dsh-util-workspace-path'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DocumentPreviewProps } from '../document/contract.ts'
import css from './AudioBody.module.css'

/** Standard document props plus the audio renderer's dictionary. */
export type AudioBodyProps = DocumentPreviewProps & PropsLocale<'sidebarAudio'>

/**
 * Play one audio file in place with the browser's native controls.
 * @param props - the file's absolute path and locale copy.
 * @returns the audio element, a preparation line, or the failure message.
 */
export function AudioBody(props: AudioBodyProps): ReactNode {
  const { absolutePath, t } = props
  const [src, setSrc] = useState<string | undefined>(undefined)
  const [failed, setFailed] = useState(false)
  const [missing, setMissing] = useState<number | null>(null)
  const addressable = useMemo(() => {
    const base = typeof document === 'undefined' ? '' : document.baseURI
    return base === '' ? undefined : fileMediaUrl(base, absolutePath)
  }, [absolutePath])
  // The route answers a versionless address with a redirect to the current
  // version, and a media element does not follow that redirect on every
  // browser. A HEAD request here follows it in JavaScript, so the element is
  // handed the versioned URL directly; the route also rotates that version
  // whenever the file changes, which a cached element never picks up.
  useEffect(() => {
    if (addressable === undefined) return
    const controller = new AbortController()
    setSrc(undefined)
    setMissing(null)
    setFailed(false)
    let retried = false
    const probe = (): void => {
      void fetch(addressable, { method: 'HEAD', signal: controller.signal }).then(
        (response) => {
          if (response.ok) { setSrc(response.url); return }
          // A restart window or a dropping host is transient; a 4xx is the file.
          if (response.status >= 500 && !retried) { retried = true; setTimeout(probe, 1500); return }
          setMissing(response.status)
        },
        () => {
          if (controller.signal.aborted) return
          if (!retried) { retried = true; setTimeout(probe, 1500); return }
          setFailed(true)
        },
      )
    }
    probe()
    return () => { controller.abort() }
  }, [addressable])
  if (addressable === undefined) return <p className={css.status} role="alert">{t('unsupported')}</p>
  // Nothing is shown until the probe names the versioned URL.
  if (src === undefined && missing === null && !failed) return null
  if (missing !== null) {
    return <p className={css.status} role="alert" data-document-audio-missing={missing}>{t('missing', { status: String(missing) })}</p>
  }
  if (failed) return <p className={css.status} role="alert" data-document-audio-failed>{t('failed')}</p>
  return (
    <div className={css.stage}>
      <audio
        className={css.audio}
        data-document-audio
        src={src}
        controls
        preload="metadata"
        onError={() => { setFailed(true) }}
      />
    </div>
  )
}
