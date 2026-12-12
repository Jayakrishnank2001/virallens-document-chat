
'use client'

import React, { useEffect, useRef, useState } from 'react'
import { AlertCircle, Download, ExternalLink, FileText, Loader2 } from 'lucide-react'
import Modal from './Modal'
import { api, DocumentRecord } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { useEscapeKey } from '@/lib/ui'

interface DocumentPreviewModalProps {
  /** The document to preview, or null when the modal is closed. */
  document: DocumentRecord | null
  onClose: () => void
  /** Called after the old document has been replaced successfully. */
  onReplaced: (newDoc: DocumentRecord, oldDocId: string) => void
}

export default function DocumentPreviewModal({
  document: doc,
  onClose,
  onReplaced,
}: DocumentPreviewModalProps) {
  const [objectUrl, setObjectUrl] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')

  const [isReplacing, setIsReplacing] = useState(false)
  const [replaceError, setReplaceError] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)

  const docId = doc?.id ?? ''

  useEffect(() => {
    if (!docId) return

    let cancelled = false
    let createdUrl = ''

    setIsLoading(true)
    setError('')
    setObjectUrl('')
    setReplaceError('')

    api
      .documentFile(docId)
      .then((blob) => {
        if (cancelled) return

        createdUrl = URL.createObjectURL(blob)
        setObjectUrl(createdUrl)
      })
      .catch((requestError) => {
        if (cancelled) return

        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Could not load this document'
        )
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true

      if (createdUrl) {
        URL.revokeObjectURL(createdUrl)
      }
    }
  }, [docId])

  useEscapeKey(Boolean(doc), onClose)

  if (!doc) return null

  const handleSaveCopy = () => {
    if (!objectUrl) return

    const link = window.document.createElement('a')
    link.href = objectUrl
    link.download = doc.fileName
    link.click()
  }

  const handleReplaceFile = async (file: File) => {
    const oldDocId = doc.id

    setIsReplacing(true)
    setReplaceError('')

    try {
      // Upload the new document first.
      const newDoc = await api.uploadDocument(file)

      // Delete the previous document only after the upload succeeds.
      await api.deleteDocument(oldDocId)

      // Notify the parent with both document IDs.
      // The parent will update the list and close this modal.
      onReplaced(newDoc, oldDocId)
    } catch (err) {
      setReplaceError(
        err instanceof Error
          ? err.message
          : 'Unable to replace the document. Please try again.'
      )
    } finally {
      setIsReplacing(false)
    }
  }

  const pageCount = doc.pageCount ?? 0

  return (
    <Modal
      title={doc.fileName}
      onClose={onClose}
      wide
      labelledBy="document-preview-title"
    >
      <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#d1fae5] text-[#16a34a]">
            <FileText className="size-5 text-[#16a34a]" />
          </span>

          <div className="min-w-0">
            <h2
              id="document-preview-title"
              title={doc.fileName}
              className="truncate text-base font-semibold text-gray-900"
            >
              {doc.fileName}
            </h2>

            <p className="text-xs text-[#554e61]">
              {doc.fileSize}
              {pageCount > 0 &&
                ` · ${pageCount} page${pageCount === 1 ? '' : 's'}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              objectUrl && window.open(objectUrl, '_blank', 'noopener')
            }
            disabled={!objectUrl || isReplacing}
            title="Open the PDF in a new browser tab"
          >
            <ExternalLink className="size-4" />
            <span className="hidden sm:inline">Open in new tab</span>
          </Button>

          <Button
            size="sm"
            onClick={handleSaveCopy}
            disabled={!objectUrl || isReplacing}
          >
            <Download className="size-4" />
            <span className="hidden sm:inline">Download</span>
          </Button>

          <Button
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={isReplacing}
            className="ml-2"
          >
            {isReplacing ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Replacing…
              </>
            ) : (
              'Replace File'
            )}
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            disabled={isReplacing}
            onChange={(e) => {
              const file = e.target.files?.[0]

              // Reset so choosing the same file again triggers onChange.
              e.target.value = ''

              if (file) {
                void handleReplaceFile(file)
              }
            }}
          />
        </div>
      </div>

      {replaceError && (
        <div className="mx-4 mb-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 sm:mx-6">
          {replaceError}
        </div>
      )}

      <div className="relative flex-1 overflow-hidden bg-white">
        {isLoading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[#554e61]">
            <Loader2 className="size-6 animate-spin text-[#0ea5e9]" />
            <p className="text-sm">Loading preview…</p>
          </div>
        )}

        {!isLoading && error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-red-50">
              <AlertCircle className="size-5 text-red-600" />
            </span>

            <p className="max-w-md text-sm text-[#554e61]">{error}</p>

            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        )}

        {!isLoading && !error && objectUrl && (
          <iframe
            src={objectUrl}
            title={`Preview of ${doc.fileName}`}
            className="h-full w-full"
          />
        )}
      </div>
    </Modal>
  )
}