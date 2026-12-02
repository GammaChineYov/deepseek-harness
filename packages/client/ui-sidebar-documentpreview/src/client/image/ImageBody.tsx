/** Image bytes streamed from the authenticated file route into a shared zoom viewport. */
import type { ContextMenuTriggerProps } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { DraggableImage } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { bindImagePan } from './pan.ts'
import type { PropsLocale, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { fileMediaUrl, pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path'
import type { DocumentPreviewProps } from '../document/contract.ts'
import { hostFileOf } from '../rpc.ts'
import { LoadingIndicator } from '../LoadingIndicator.tsx'
import { ZoomViewport, zoomSurfaceClass } from '../zoom/ZoomViewport.tsx'
import { DEFAULT_ZOOM, type ZoomInjected, type ZoomStore } from '../zoom/store.ts'
import type { ZoomLabels, ZoomPreference } from '../zoom/types.ts'
import type {} from './locales.ts'
import css from './ImageBody.module.css'

const IMAGE_MEDIA_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
} as const

type ImageMediaType = typeof IMAGE_MEDIA_TYPES[keyof typeof IMAGE_MEDIA_TYPES]

/** Image-only operations injected alongside the shared zoom lifecycle. */
export interface ImageBodyInjected extends ZoomInjected {
  readonly fileDrag: import('@deepseek-ai/dsh-client-ui-primitives/client').FileDragActions
}

/** Standard document props plus the image renderer's dictionary. */
export type ImageBodyProps = DocumentPreviewProps & PropsLocale<'sidebarImage'> & PropsStore<ZoomStore> & ImageBodyInjected

/**
 * Resolve a supported filename to the media type assigned to its source.
 * @param path - decoded workspace file path.
 * @returns the image media type, or undefined for an unregistered suffix.
 */
export function imageMediaType(path: string): ImageMediaType | undefined {
  const normalized = path.replaceAll('\\', '/')
  const name = normalized.slice(normalized.lastIndexOf('/') + 1).toLowerCase()
  const extension = name.slice(name.lastIndexOf('.') + 1) as keyof typeof IMAGE_MEDIA_TYPES
  return IMAGE_MEDIA_TYPES[extension]
}

/**
 * Present a streamed image with fit-width and fixed-scale viewing.
 * @param props - the file's absolute path, resource identity, and locale.
 * @returns a rounded image fitted or scaled at its intrinsic aspect ratio.
 */
export function ImageBody(props: ImageBodyProps): ReactNode {
  const { getTriggerProps } = props.useContextMenu()
  const { absolutePath, version, resourceAddress, t } = props
  const { tab } = props.useTabInfo()
  const preference = props.useStore(state => state.byTab[tab.id] ?? DEFAULT_ZOOM)
  const path = useMemo(() => hostFileOf(resourceAddress).path, [resourceAddress])
  const mediaType = imageMediaType(absolutePath) ?? imageMediaType(path)
  const setPreference = useCallback((value: ZoomPreference): void => {
    props.actions.zoom(tab.id, value)
  }, [props.actions, tab.id])

  useEffect(() => { props.retainTab(tab.id, tab.signal) }, [props.retainTab, tab.id, tab.signal])

  // The version pins the URL the route would otherwise redirect to; the element
  // then paints as bytes arrive instead of waiting for a complete read.
  const addressable = useMemo(() => {
    const base = typeof document === 'undefined' ? '' : document.baseURI
    return base === '' ? undefined : fileMediaUrl(base, absolutePath)
  }, [absolutePath])
  const url = addressable === undefined || version === undefined
    ? undefined
    : `${addressable}&v=${encodeURIComponent(version)}`

  if (mediaType === undefined || addressable === undefined) {
    return <p className={css.status} role="alert">{t('unsupported')}</p>
  }
  if (url === undefined) return null
  const { name } = pathPartsOf(absolutePath)
  const labels: ZoomLabels = {
    controls: t('zoomControls'), menu: t('zoomMenu'), out: t('zoomOut'), into: t('zoomIn'),
    fitWidth: t('zoomFitWidth'), value: percent => t('zoomValue', { percent }),
  }
  return <LoadedImage
    key={url}
    fileDrag={props.fileDrag}
    contextMenuProps={getTriggerProps({ kind: 'image', value: { sessionId: props.sessionId, path: absolutePath, url, mediaType } })}
    resourceAddress={resourceAddress}
    url={url}
    name={name}
    preference={preference}
    onPreference={setPreference}
    labels={labels}
    signal={tab.signal}
    scrollportRef={props.scrollportRef}
    t={t}
  />
}

/** SVG stays in the browser's static image mode because its bytes only reach an img Blob URL. */
function LoadedImage({
  url, name, resourceAddress, preference, onPreference, labels, signal, scrollportRef, t, fileDrag, contextMenuProps,
}: {
  readonly contextMenuProps: ContextMenuTriggerProps
  readonly fileDrag: ImageBodyInjected['fileDrag']
  readonly url: string
  readonly name: string
  readonly resourceAddress: string
  readonly preference: ZoomPreference
  readonly onPreference: (preference: ZoomPreference) => void
  readonly labels: ZoomLabels
  readonly signal: AbortSignal
  readonly scrollportRef: ImageBodyProps['scrollportRef']
  readonly t: ImageBodyProps['t']
}): ReactNode {
  const releasePan = useRef<() => void>(undefined)
  const attachImage = useCallback((image: HTMLImageElement | null): void => {
    releasePan.current?.()
    releasePan.current = image === null ? undefined : bindImagePan(image)
  }, [])
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [width, setWidth] = useState<number>()
  return <ZoomViewport
    preference={preference}
    intrinsicWidth={width}
    horizontalInset={24}
    labels={labels}
    signal={signal}
    scrollportRef={scrollportRef}
    onPreference={onPreference}
  >
    <div className={css.frame} data-image-preview>
      {state === 'loading' && <LoadingIndicator label={t('loading')} />}
      {state === 'failed' && <p className={css.status} role="alert">{t('failed')}</p>}
      <div className={`${css.surface} ${zoomSurfaceClass}`} data-document-zoom-surface
        style={{ '--document-zoom-width': `${width ?? 0}px` } as CSSProperties} hidden={state !== 'ready'}>
        <DraggableImage
          fileDrag={fileDrag}
          {...contextMenuProps}
          resourceAddress={resourceAddress}
          ref={attachImage}
          className={css.image}
          src={url}
          alt={t('preview', { name })}
          decoding="async"
          name={name}
          referrerPolicy="no-referrer"
          onLoad={(event) => { setWidth(event.currentTarget.naturalWidth); setState('ready') }}
          onError={() => { setState('failed') }}
        />
      </div>
    </div>
  </ZoomViewport>
}
