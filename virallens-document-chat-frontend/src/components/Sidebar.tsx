'use client'
import { Button } from '@/components/ui/button'
import { LayoutGrid, FileText, MessageSquare, History, Settings, LogOut, Sparkles, X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { AuthUser } from '@/lib/api'

interface Props {
  activeTab: string
  onTabChange: (tab: string) => void
  onLogout: () => void
  user?: AuthUser | null
  onClose?: () => void
}

export default function Sidebar({ activeTab, onTabChange, onLogout, user, onClose }: Props) {
  const items: [string, string, LucideIcon][] = [
    ['overview', 'Overview', LayoutGrid],
    ['documents', 'Documents', FileText],
    ['chat', 'Chat', MessageSquare],
    ['conversations', 'Conversations', History],
  ]
  const initials =
    (user?.name ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '?'

  const handleTabClick = (tab: string) => {
    onTabChange(tab)
    if (onClose) onClose()
  }

  const handleLogoutClick = () => {
    if (onClose) onClose()
    onLogout()
  }

  return (
    <aside className="relative flex h-full w-[260px] shrink-0 flex-col border-r border-[#7dd3fc] bg-white px-4 py-6 shadow-sm md:w-[244px]">
      <div className="flex items-center justify-between px-3">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#22c55e] to-[#16a34a] text-sm font-bold text-white">
            D
          </span>
          <div>
            <p className="font-bold tracking-tight text-[#0284c7]">
              DocuLens
            </p>
            <p className="text-[10px] uppercase tracking-widest text-[#7dd3fc]">Knowledge assistant</p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="rounded-lg p-1.5 text-[#0ea5e9] hover:bg-[#ecfdf5] hover:text-[#22c55e] md:hidden"
          >
            <X className="size-5" />
          </button>
        )}
      </div>

      <Button
        onClick={() => handleTabClick('chat')}
        className="mt-8 rounded-xl bg-[#22c55e] py-5 shadow-[0_10px_24px_-12px_#22c55e] hover:bg-[#16a34a]"
      >
        <Sparkles className="size-4" />
        New conversation
      </Button>

      <nav className="mt-8 flex flex-col gap-1">
        {items.map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => handleTabClick(String(id))}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition',
              activeTab === id
                ? 'bg-[#d1fae5] font-medium text-[#16a34a]'
                : 'text-[#6b7280] hover:bg-[#ecfdf5] hover:text-[#0284c7]',
            )}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-1">
        <button
          onClick={() => handleTabClick('settings')}
          className={cn(
            'flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition',
            activeTab === 'settings' ? 'bg-[#d1fae5] text-[#16a34a]' : 'text-[#6b7280] hover:bg-[#ecfdf5]',
          )}
        >
          <Settings className="size-4" />
          Settings
        </button>
        <button
          onClick={handleLogoutClick}
          className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#c23a5b] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
        >
          <LogOut className="size-4" />
          Log out
        </button>

        <div className="mt-4 flex items-center gap-3 border-t border-[#eeeaf2] px-2 pt-4">
          <div className="grid size-9 shrink-0 place-items-center rounded-full bg-[#d1fae5] text-xs font-bold text-[#16a34a]">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user?.name ?? 'Guest'}</p>
            <p className="truncate text-xs text-[#7dd3fc]">
              {user?.workspaceName ?? user?.email ?? 'Not signed in'}
            </p>
          </div>
        </div>
      </div>
    </aside>
  )
}