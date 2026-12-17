import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../api/client'
import { Button, FileDrop, SidePanel } from '../../components'
import { FileIcon } from '../../components/icons'
import type { CvInfo } from './myProfileTypes'

export function CvUpload({ initial, userId }: { initial: CvInfo; userId: number }) {
  const [current, setCurrent] = useState(initial)
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const [preview, setPreview] = useState<string | null>(null)
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  async function openCv() {
    if (!current.cvFileName || busy || opening) return
    setOpening(true)
    setError('')
    try {
      const { blob } = await api.download('/trainees/' + userId + '/cv', current.cvFileName)
      if (blob.type !== 'application/pdf') {
        setError('Could not open this PDF.')
        return
      }
      setPreview(URL.createObjectURL(blob))
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setOpening(false)
    }
  }

  async function upload() {
    if (!file || busy) return
    const body = new FormData()
    body.append('cv', file)
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post<{ data: CvInfo }>('/me/cv', body)
      setCurrent(data)
      setFile(null)
      setSaved(true)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="min-w-0 space-y-3 [overflow-wrap:anywhere]">
      <h3 className="text-sm font-semibold">CV</h3>
      {current.cvFileName && (
        <div className="flex items-center gap-3 rounded-lg border border-line p-4">
          <span aria-hidden="true" className="shrink-0">
            <FileIcon />
          </span>
          <span className="min-w-0 flex-1 font-semibold">{current.cvFileName}</span>
          <button
            type="button"
            onClick={openCv}
            disabled={busy || opening}
            className="cursor-pointer font-semibold text-brand underline focus-visible:outline-2"
          >
            {opening ? 'Opening…' : 'Open'}
          </button>
        </div>
      )}
      {preview && (
        <SidePanel open title="My CV" onClose={() => setPreview(null)}>
          <iframe title="CV preview" className="h-[65vh] w-full" src={preview} />
          <a
            href={preview}
            download={current.cvFileName ?? 'CV.pdf'}
            className="text-brand underline"
          >
            Download CV
          </a>
        </SidePanel>
      )}
      <FileDrop
        label="CV file"
        hint={
          current.cvFileName
            ? 'Drag a new PDF here to replace the current CV. Up to 5 MB.'
            : 'PDF only, up to 5 MB.'
        }
        file={file}
        disabled={busy}
        error={error}
        onFileChange={(next) => {
          setFile(next)
          setSaved(false)
          setError('')
        }}
      />
      {current.warning && (
        <p role="alert" className="rounded-control bg-warn-tint p-3 text-sm text-warn">
          {current.warning}
        </p>
      )}
      {file && current.cvFileName && (
        <p className="text-sm text-muted">This will replace {current.cvFileName}.</p>
      )}
      {file && (
        <Button onClick={upload} disabled={opening} loading={busy}>
          {current.cvFileName ? 'Replace CV' : 'Upload CV'}
        </Button>
      )}
      {saved && (
        <p role="status" className="text-sm text-ok">
          CV saved.
        </p>
      )}
    </section>
  )
}
