
'use client'

import React, { useEffect, useState } from 'react'
import Header from './Header'
import DocumentCard from './DocumentCard'
import { api, DocumentRecord, formatTimestamp } from '@/lib/api'
import { errorText, useDeleteConfirm } from '@/lib/ui'
import UploadModal from './UploadModal'
import ConfirmModal from './ConfirmModal'
import DocumentPreviewModal from './DocumentPreviewModal'

interface ReplacementInfo {
    newDoc: DocumentRecord
    oldDocId: string
}

export default function DocumentsPage() {
    const [documents, setDocuments] = useState<DocumentRecord[]>([])
    const [isUploadOpen, setIsUploadOpen] = useState(false)
    const [pendingPreview, setPendingPreview] = useState<DocumentRecord | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    const confirm = useDeleteConfirm<DocumentRecord>()

    const refresh = async (replacement?: ReplacementInfo) => {
        try {
            const latestDocuments = await api.documents()

            if (replacement) {
                const { newDoc, oldDocId } = replacement

                // Remove the old document from the refreshed list.
                const updatedDocuments = latestDocuments.filter(
                    (doc) => doc.id !== oldDocId
                )

                // If the new document is not present in the API response yet,
                // add it so the UI doesn't continue showing the old document.
                const newDocAlreadyExists = updatedDocuments.some(
                    (doc) => doc.id === newDoc.id
                )

                if (!newDocAlreadyExists) {
                    updatedDocuments.unshift(newDoc)
                }

                setDocuments(updatedDocuments)
            } else {
                setDocuments(latestDocuments)
            }

            setError('')
        } catch (requestError) {
            setError(errorText(requestError, 'Could not load documents'))

            // Keep the replacement visible even if the list refresh fails.
            if (replacement) {
                setDocuments((currentDocuments) => {
                    const withoutOldDocument = currentDocuments.filter(
                        (doc) =>
                            doc.id !== replacement.oldDocId &&
                            doc.id !== replacement.newDoc.id
                    )

                    return [replacement.newDoc, ...withoutOldDocument]
                })
            }
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        void refresh()
    }, [])

    // While any document is still processing, keep polling until it finishes.
    useEffect(() => {
        if (!documents.some((doc) => doc.status === 'processing')) return

        const timer = setTimeout(() => {
            void refresh()
        }, 4000)

        return () => clearTimeout(timer)
    }, [documents])

    // Auto-hide the success message.
    useEffect(() => {
        if (!success) return

        const timer = setTimeout(() => {
            setSuccess('')
        }, 4000)

        return () => clearTimeout(timer)
    }, [success])

    const handleUpload = async (file: File) => {
        try {
            await api.uploadDocument(file)

            setError('')
            await refresh()
        } catch (requestError) {
            setError(errorText(requestError, 'Upload failed'))
        }
    }

    const confirmDelete = async () => {
        if (!confirm.pending) return

        try {
            confirm.setDeleting(true)

            await api.deleteDocument(confirm.pending.id)

            setError('')
            await refresh()
        } catch (requestError) {
            setError(errorText(requestError, 'Delete failed'))
        } finally {
            confirm.setDeleting(false)
            confirm.setPending(null)
        }
    }

    // Called by DocumentPreviewModal after the replacement succeeds.
    
    const handleReplaced = async (
        newDoc: DocumentRecord,
        oldDocId: string
    ) => {
        // Validate the upload response before updating the UI.
        if (!newDoc?.id || !newDoc?.fileName) {
            setError('The replacement upload returned invalid document data.')
            return
        }

        // Close the preview modal.
        setPendingPreview(null)

        // Remove the old document and add the new one immediately.
        setDocuments((currentDocuments) => [
            newDoc,
            ...currentDocuments.filter(
                (doc) => doc.id !== oldDocId && doc.id !== newDoc.id
            ),
        ])

        setError('')
        setSuccess(
            `"${newDoc.fileName}" replaced the previous document successfully.`
        )

        // Synchronize with the backend.
        await refresh()
    }


    return (
        <div className="flex flex-1 flex-col bg-gray-50">
            <Header
                title="Documents"
                description="Upload and manage your PDF documents. Our system will process them to make them searchable with AI."
                showUploadButton
                onUpload={() => setIsUploadOpen(true)}
            />

            <div className="flex-1 overflow-y-auto p-8">
                {success && (
                    <div className="mb-4 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                        {success}
                    </div>
                )}

                {error && (
                    <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        {error}
                    </div>
                )}

                <div className="space-y-3">
                    {isLoading && documents.length === 0 && (
                        <p className="text-sm text-gray-500">
                            Loading your documents…
                        </p>
                    )}

                    {!isLoading && documents.length === 0 && !error && (
                        <p className="text-sm text-gray-500">
                            No documents yet. Upload a PDF to start building your knowledge base.
                        </p>
                    )}

                    {documents.map((doc) => (
                        <DocumentCard
                            key={doc.id}
                            fileName={doc.fileName}
                            fileSize={doc.fileSize}
                            status={doc.status}
                            uploadedAt={formatTimestamp(doc.uploadedAt)}
                            onPreview={() => setPendingPreview(doc)}
                            onDelete={() => confirm.open(doc)}
                        />
                    ))}
                </div>
            </div>

            <UploadModal
                isOpen={isUploadOpen}
                onClose={() => setIsUploadOpen(false)}
                onUpload={handleUpload}
            />

            <ConfirmModal
                isOpen={confirm.pending !== null}
                title="Delete document"
                message={`"${confirm.pending?.fileName ?? ''}" will be permanently removed from your knowledge base. This cannot be undone.`}
                busy={confirm.deleting}
                onConfirm={() => void confirmDelete()}
                onClose={confirm.close}
            />

            <DocumentPreviewModal
                document={pendingPreview}
                onClose={() => setPendingPreview(null)}
                onReplaced={handleReplaced}
            />
        </div>
    )
}