// "Export to Excel" for the register and the placement overview (SCRUM-38).
// Pass the export URL with the same filters as the page, ex:
// <ExportButton path={`/cohorts/${cohortId}/register/export`} query={{ month }} fileName="attendance.xlsx" />
// The file downloads under the name the server gives (Content-Disposition), else fileName.

import { useState } from 'react'
import { api, errorMessage } from '../api/client'
import { Button } from './Button'

interface ExportButtonProps {
  path: string
  query?: Record<string, string | number | undefined>
  // Used only if the server doesn't name the file
  fileName: string
  label?: string
  // While the page's filters can't make a file yet, ex: no month picked
  disabled?: boolean
}

// Firefox and Safari can cancel a download whose file is freed in the same moment
const FREE_FILE_AFTER_MS = 10_000

export function ExportButton({
  path,
  query,
  fileName,
  label = 'Export to Excel',
  disabled = false,
}: ExportButtonProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onExport() {
    setLoading(true)
    setError(null)

    try {
      const file = await api.download(path, fileName, { query })
      const url = URL.createObjectURL(file.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.fileName
      document.body.append(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), FREE_FILE_AFTER_MS)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant="secondary" onClick={onExport} loading={loading} disabled={disabled}>
        {loading ? 'Preparing the file' : label}
      </Button>
      {error && (
        <span role="alert" className="text-sm font-semibold text-danger">
          {error}
        </span>
      )}
    </div>
  )
}
