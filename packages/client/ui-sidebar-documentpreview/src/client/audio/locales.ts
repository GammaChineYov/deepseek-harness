/** Locale-owned audio renderer labels and status text. */
export const zh = {
  title: '音频',
  missing: '读不到这个音频（HTTP {status}）：文件可能已被移动、删除，或这个链接是相对路径、指到了别处。',
  failed: '无法播放这个音频：文件已读到，但编码不受浏览器支持或数据已损坏。',
  unsupported: '音频预览需要文件的绝对路径。',
} satisfies Record<string, string>

/** Audio renderer dictionary keys. */
export type AudioPreviewKey = keyof typeof zh

/** English dictionary with the same keys as the Chinese dictionary. */
export const en = {
  title: 'Audio',
  missing: 'This audio could not be read (HTTP {status}): the file may have moved or been deleted, or the link is relative and points elsewhere.',
  failed: 'This audio could not be played: the file was read, but its codec is unsupported or its data is damaged.',
  unsupported: 'Audio preview requires the absolute file path.',
} satisfies Record<AudioPreviewKey, string>

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Audio preview selection and status text. */
    sidebarAudio: AudioPreviewKey
  }
}

/** Japanese copy, checked against the English keys. */
export const ja = {
  title: '音声',
  missing: 'この音声を読み込めませんでした（HTTP {status}）。ファイルが移動・削除されたか、リンクが相対パスで別の場所を指している可能性があります。',
  failed: 'この音声を再生できませんでした。ファイルは読み込めましたが、コーデックが未対応かデータが壊れています。',
  unsupported: '音声プレビューにはファイルの絶対パスが必要です。',
} satisfies Record<keyof typeof en, string>

/** Spanish dictionary, checked against the English keys. */
export const es = {
  title: 'Audio',
  missing: 'No se pudo leer este audio (HTTP {status}): puede haberse movido o eliminado, o el enlace es relativo y apunta a otro sitio.',
  failed: 'No se pudo reproducir este audio: el archivo se leyó, pero su códec no es compatible o los datos están dañados.',
  unsupported: 'La vista previa de audio requiere la ruta absoluta del archivo.',
} satisfies Record<keyof typeof en, string>

/** French dictionary, checked against the English keys. */
export const fr = {
  title: 'Audio',
  missing: "Impossible de lire cet audio (HTTP {status}) : le fichier a peut-être été déplacé ou supprimé, ou le lien est relatif et pointe ailleurs.",
  failed: "Cet audio n'a pas pu être lu : le fichier a été lu, mais son codec n'est pas pris en charge ou ses données sont corrompues.",
  unsupported: "L'aperçu audio nécessite le chemin absolu du fichier.",
} satisfies Record<keyof typeof en, string>

/** German dictionary, checked against the English keys. */
export const de = {
  title: 'Audio',
  missing: 'Diese Audiodatei konnte nicht gelesen werden (HTTP {status}): Die Datei wurde möglicherweise verschoben oder gelöscht, oder der Link ist relativ und zeigt woanders hin.',
  failed: 'Diese Audiodatei konnte nicht abgespielt werden: Die Datei wurde gelesen, aber ihr Codec wird nicht unterstützt oder ihre Daten sind beschädigt.',
  unsupported: 'Die Audiovorschau benötigt den absoluten Dateipfad.',
} satisfies Record<keyof typeof en, string>

/** Russian dictionary, checked against the English keys. */
export const ru = {
  title: 'Аудио',
  missing: 'Не удалось прочитать этот аудиофайл (HTTP {status}): файл мог быть перемещён или удалён, либо ссылка относительная и указывает в другое место.',
  failed: 'Не удалось воспроизвести этот аудиофайл: файл прочитан, но его кодек не поддерживается или данные повреждены.',
  unsupported: 'Для предпросмотра аудио требуется абсолютный путь к файлу.',
} satisfies Record<keyof typeof en, string>

/** Portuguese dictionary, checked against the English keys. */
export const pt = {
  title: 'Áudio',
  missing: 'Não foi possível ler este áudio (HTTP {status}): o arquivo pode ter sido movido ou excluído, ou o link é relativo e aponta para outro lugar.',
  failed: 'Não foi possível reproduzir este áudio: o arquivo foi lido, mas o codec não é suportado ou os dados estão corrompidos.',
  unsupported: 'A visualização de áudio requer o caminho absoluto do arquivo.',
} satisfies Record<keyof typeof en, string>
