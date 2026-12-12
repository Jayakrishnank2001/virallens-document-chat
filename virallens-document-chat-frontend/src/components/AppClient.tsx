'use client'
import React, { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { Menu } from 'lucide-react'
import Sidebar from '@/components/Sidebar'
import LoginPage from '@/components/LoginPage'
import { api, AuthUser, clearSession, getToken, saveSession } from '@/lib/api'
import DocumentsPage from './DocumentsPage'
import ChatPage from './ChatPage'
import ConversationsPage from './ConversationsPage'
import OverviewPage from './OverviewPage'

function Shell() {
    const navigate = useNavigate()
    const location = useLocation()
    const [auth, setAuth] = useState(false)
    const [user, setUser] = useState<AuthUser | null>(null)
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

    // If a token from a previous session exists in localStorage, ask the
    // backend whether it is still valid (401 -> stale token, log out).
    useEffect(() => {
        if (!getToken()) return
        void api
            .me()
            .then((currentUser) => {
                setUser(currentUser)
                setAuth(true)
            })
            .catch(() => {
                clearSession()
                setAuth(false)
            })
    }, [])

    const handleLogin = async (
        email: string,
        password: string,
    ): Promise<{ success: boolean; error?: string }> => {
        try {
            const { token, user: loggedIn } = await api.login(email, password)
            saveSession(token, loggedIn)
            setUser(loggedIn)
            setAuth(true)
            navigate('/overview')
            return { success: true }
        } catch (error) {
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unable to sign in',
            }
        }
    }

    const handleLogout = () => {
        setMobileMenuOpen(false)
        // best effort - tell the backend to invalidate the session token
        void api.logout().catch(() => { })
        clearSession()
        setUser(null)
        setAuth(false)
    }

    // Called by LoginPage after a successful OTP signup - the backend has
    // already created the user and returned a session token.
    const handleAuthenticated = (token: string, loggedIn: AuthUser) => {
        saveSession(token, loggedIn)
        setUser(loggedIn)
        setAuth(true)
        navigate('/overview')
    }

    if (!auth) return <LoginPage onLogin={handleLogin} onAuthenticated={handleAuthenticated} />

    const active = location.pathname.slice(1) || 'overview'
    const go = (tab: string) => {
        setMobileMenuOpen(false)
        navigate(`/${tab}`)
    }

    return (
        <div
            className={`${active === 'chat' ? 'h-screen overflow-hidden' : 'min-h-screen overflow-y-auto'} bg-[#f2f6f8] md:flex`}
        >

            {/* Desktop Sidebar */}
            <div className="hidden md:fixed md:inset-y-0 md:left-0 md:z-20 md:block md:w-[244px]">
                <Sidebar activeTab={active as any} onTabChange={go as any} onLogout={handleLogout} user={user} />
            </div>

            {/* Mobile Drawer Backdrop & Sidebar */}
            {mobileMenuOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity md:hidden"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                />
            )}
            <div
                className={`fixed inset-y-0 left-0 z-50 transform transition-transform duration-200 ease-in-out md:hidden ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
                    }`}
            >
                <Sidebar
                    activeTab={active as any}
                    onTabChange={go as any}
                    onLogout={handleLogout}
                    user={user}
                    onClose={() => setMobileMenuOpen(false)}
                />
            </div>

            <div
                className={`${active === 'chat' ? 'flex h-full min-h-0' : 'flex min-h-screen'} min-w-0 flex-1 flex-col md:ml-[244px]`}
            >
                {/* Mobile Top Bar */}
                <div className="flex items-center justify-between border-b border-[#7dd3fc] bg-white/90 px-4 py-3 backdrop-blur md:hidden">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                            className="grid size-9 place-items-center rounded-xl border border-[#7dd3fc] bg-[#ecfdf5] text-[#0ea5e9] transition hover:bg-[#d1fae5] hover:text-[#16a34a]"
                        >
                            <Menu className="size-5" />
                        </button>
                        <span className="font-semibold text-[#0ea5e9]">DocuLens</span>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => go('chat')}
                            className="rounded-lg bg-[#22c55e] px-2.5 py-1 text-xs font-medium text-white shadow-sm hover:bg-[#16a34a]"
                        >
                            + Create account
                        </button>
                    </div>
                </div>

                <Routes>
                    <Route path="/" element={<OverviewPage onAsk={() => go('chat')} />} />
                    <Route path="/overview" element={<OverviewPage onAsk={() => go('chat')} />} />
                    <Route path="/documents" element={<DocumentsPage />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/conversations" element={<ConversationsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
            </div>
        </div>
    )
}

export default function AppClient() {
    return (
        <BrowserRouter>
            <Shell />
        </BrowserRouter>
    )
}


