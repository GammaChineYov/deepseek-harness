/**
 * Video bytes streamed straight from the authenticated file route.
 *
 * A video is never read into the document's byte buffer: the element points at
 * `/api/file`, so playback starts as the server sends bytes instead of waiting
 * for a complete-file read (which the 32 MB complete cap would refuse for a
 * normal sized video). The route stays authenticated by the page's own
 * session cookie; the element therefore needs an absolute path, which the
 * document owner fills in once the file's metadata resolves.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { fileMediaUrl } from '@deepseek-ai/dsh-util-workspace-path'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DocumentPreviewProps } from '../document/contract.ts'
import css from './VideoBody.module.css'

/** Standard document props plus the video renderer's dictionary. */
export type VideoBodyProps = DocumentPreviewProps & PropsLocale<'sidebarVideo'>

/**
 * Play one video file in place with the browser's native controls.
 * @param props - the file's absolute path and locale copy.
 * @returns the video element, a preparation line, or the failure message.
 */
export function VideoBody(props: VideoBodyProps): ReactNode {
  const { absolutePath, version, t } = props
  const [failed, setFailed] = useState(false)
  const [missing, setMissing] = useState<number | null>(null)
  const addressable = useMemo(() => {
    const base = typeof document === 'undefined' ? '' : document.baseURI
    return base === '' ? undefined : fileMediaUrl(base, absolutePath)
  }, [absolutePath])
  // The version pins the URL the route would otherwise redirect to: a media
  // element that has to follow a redirect stalls at 0:00 on mobile browsers.
  const url = addressable === undefined || version === undefined
    ? undefined
    : `${addressable}&v=${encodeURIComponent(version)}`
  // A media element reports every failure as one opaque error code, so the
  // status is taken from the same route first: "the file is gone" and "the
  // browser cannot decode it" need different sentences, and only the status
  // tells them apart.
  useEffect(() => {
    if (url === undefined) return
    const controller = new AbortController()
    setMissing(null)
    setFailed(false)
    void fetch(url, { method: 'HEAD', signal: controller.signal }).then(
      (response) => { if (!response.ok) setMissing(response.status) },
      () => { /* The element's own error covers an unreachable route. */ },
    )
    return () => { controller.abort() }
  }, [url])
  if (addressable === undefined) return <p className={css.status} role="alert">{t('unsupported')}</p>
  // The version arrives with the file's metadata; render nothing until then.
  if (url === undefined) return null
  if (missing !== null) {
    return <p className={css.status} role="alert" data-document-video-missing={missing}>{t('missing', { status: String(missing) })}</p>
  }
  if (failed) return <p className={css.status} role="alert" data-document-video-failed>{t('failed')}</p>
  return (
    <div className={css.stage}>
      <video
        className={css.video}
        data-document-video
        src={url}
        controls
        playsInline
        preload="metadata"
        onError={() => { setFailed(true) }}
      />
    </div>
  )
}
