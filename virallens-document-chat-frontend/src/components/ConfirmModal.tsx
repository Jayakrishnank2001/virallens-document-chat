'use client'

import React from 'react'
import { AlertTriangle } from 'lucide-react'
import Modal from './Modal'
import { Button } from '@/components/ui/button'

interface ConfirmModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  busy?: boolean
  onConfirm: () => void
  onClose: () => void
}

export default function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  busy = false,
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  if (!isOpen) return null

  return (
    <Modal title={title} onClose={onClose} dismissable={!busy} labelledBy="confirm-modal-title">
      <div className="p-6">
        <div className="flex gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#d1fae5] text-[#16a34a]">
            <AlertTriangle className="size-5 text-[#16a34a]" />
          </span>
          <p className="pt-1.5 text-sm leading-6 text-[#6b7280]">{message}</p>
        </div>
        <div className="mt-6 flex gap-3">
          <Button variant="outline" onClick={onClose} disabled={busy} className="flex-1 text-[#6b7280] hover:bg-[#ecfdf5] hover:text-[#0ea5e9]">
            {cancelLabel}
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={busy}
            className="flex-1 bg-[#22c55e] text-white hover:bg-[#16a34a]"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  )
}