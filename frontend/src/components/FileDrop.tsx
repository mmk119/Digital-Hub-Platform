// The PDF upload area for CVs and job descriptions: drop a file or choose one.
// It checks the type and size here so people know right away; the server checks again.

import { useId, useRef, useState, type DragEvent } from 'react'
import { Button } from './Button'
import { FileIcon } from './icons'

const MAX_MB = 5

interface FileDropProps {
  label: string
  // The chosen file, or null
  file: File | null
  onFileChange: (file: File | null) => void
  // A file already saved on the server, ex: "Jeneen-Abou-Laila-CV.pdf"
  currentFileName?: string | null
  hint?: string
  // An error from the server, ex: "Upload a PDF file."
  error?: string | null
  disabled?: boolean
}

function isPdf(file: File): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
}

function formatSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.ceil(bytes / 1024)} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function FileDrop({
  label,
  file,
  onFileChange,
  currentFileName,
  hint = `PDF only, up to ${MAX_MB} MB.`,
  error,
  disabled = false,
}: FileDropProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const hintId = useId()
  const errorId = useId()
  const [dragging, setDragging] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const shownError = localError ?? error ?? null

  function choose(next: File | undefined) {
    if (!next) {
      return
    }
    if (!isPdf(next)) {
      setLocalError('Upload a PDF file.')
      return
    }
    if (next.size > MAX_MB * 1024 * 1024) {
      setLocalError(`The file is bigger than ${MAX_MB} MB.`)
      return
    }
    setLocalError(null)
    onFileChange(next)
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragging(false)
    if (!disabled) {
      choose(event.dataTransfer.files[0])
    }
  }

  function remove() {
    onFileChange(null)
    setLocalError(null)
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold">
        {label}
      </label>

      {file ? (
        <div className="flex items-center gap-3 rounded-control border border-line bg-paper p-3">
          <span className="text-brand">
            <FileIcon />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-semibold">{file.name}</span>
            <span className="text-sm text-muted">{formatSize(file.size)}</span>
          </span>
          <Button variant="quiet" onClick={remove} disabled={disabled}>
            Remove file
          </Button>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center gap-2 rounded-control border-2 border-dashed p-6 text-center ${dragging ? 'border-brand bg-brand-tint' : 'border-line-strong bg-paper-2'} ${shownError ? 'border-danger' : ''}`}
        >
          <span className="text-[15px]">Drop the PDF here, or</span>
          <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={disabled}>
            {currentFileName ? 'Replace file' : 'Choose a file'}
          </Button>
          {currentFileName && (
            <span className="text-sm text-muted">
              Current file: <span className="font-semibold text-ink">{currentFileName}</span>
            </span>
          )}
        </div>
      )}

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        disabled={disabled}
        aria-describedby={shownError ? `${hintId} ${errorId}` : hintId}
        aria-invalid={shownError ? true : undefined}
        onChange={(event) => choose(event.target.files?.[0])}
      />
      <span id={hintId} className="text-sm text-muted">
        {hint}
      </span>
      {shownError && (
        <span id={errorId} role="alert" className="text-sm font-semibold text-danger">
          {shownError}
        </span>
      )}
    </div>
  )
}
