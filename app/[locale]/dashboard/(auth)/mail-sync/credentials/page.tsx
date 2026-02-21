'use client';

import { useState, useEffect } from 'react';

// Types
interface Credential {
    id: string;
    user_id: string;
    platform: 'microsoft' | 'google';
    auth_mode: 'individual_oauth' | 'secretary_user' | 'domain_delegation';
    status: 'active' | 'expired' | 'revoked';
    token_expires_at: string | null;
    last_used_at: string | null;
    created_at: string;
}

// Mock data for UI development
const MOCK_CREDENTIALS: Credential[] = [
    {
        id: 'cred-1',
        user_id: 'user-1',
        platform: 'microsoft',
        auth_mode: 'individual_oauth',
        status: 'active',
        token_expires_at: new Date(Date.now() + 3600000).toISOString(),
        last_used_at: new Date().toISOString(),
        created_at: new Date(Date.now() - 86400000).toISOString(),
    },
    {
        id: 'cred-2',
        user_id: 'user-2',
        platform: 'google',
        auth_mode: 'domain_delegation',
        status: 'active',
        token_expires_at: null,
        last_used_at: new Date(Date.now() - 3600000).toISOString(),
        created_at: new Date(Date.now() - 172800000).toISOString(),
    },
    {
        id: 'cred-3',
        user_id: 'user-3',
        platform: 'microsoft',
        auth_mode: 'secretary_user',
        status: 'expired',
        token_expires_at: new Date(Date.now() - 7200000).toISOString(),
        last_used_at: null,
        created_at: new Date(Date.now() - 604800000).toISOString(),
    },
];

const AUTH_MODE_LABELS: Record<string, string> = {
    individual_oauth: 'Individual OAuth',
    secretary_user: 'Secretary User',
    domain_delegation: 'Domain Delegation',
};

const AUTH_MODE_COLORS: Record<string, string> = {
    individual_oauth: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
    secretary_user: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
    domain_delegation: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
};

const STATUS_COLORS: Record<string, string> = {
    active: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300',
    expired: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300',
    revoked: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
};

export default function CredentialsPage() {
    const [credentials, setCredentials] = useState<Credential[]>(MOCK_CREDENTIALS);
    const [activeTab, setActiveTab] = useState<'all' | 'microsoft' | 'google'>('all');
    const [showSetupModal, setShowSetupModal] = useState(false);
    const [setupType, setSetupType] = useState<'individual' | 'secretary' | 'delegation'>('individual');

    const filtered = activeTab === 'all'
        ? credentials
        : credentials.filter(c => c.platform === activeTab);

    const handleRevoke = (id: string) => {
        setCredentials(prev => prev.map(c => c.id === id ? { ...c, status: 'revoked' as const } : c));
    };

    const handleConnect = (platform: 'microsoft' | 'google') => {
        // In production: redirect to /auth/{platform}/authorize?tenant_id=...&user_id=...
        alert(`Would redirect to OAuth flow for ${platform}`);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Auth Credentials</h1>
                    <p className="text-muted-foreground mt-1">
                        Manage email connection credentials for all users. Supports Individual OAuth, Secretary User, and Domain Delegation.
                    </p>
                </div>
                <button
                    onClick={() => setShowSetupModal(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14" /></svg>
                    Add Credential
                </button>
            </div>

            {/* Auth Mode Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border bg-card p-5 space-y-2">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-blue-600"><circle cx="12" cy="12" r="10" /><path d="M12 8v8M8 12h8" /></svg>
                        </div>
                        <h3 className="font-semibold">Individual OAuth</h3>
                    </div>
                    <p className="text-xs text-muted-foreground">Each user connects their own email account via OAuth consent flow.</p>
                    <div className="flex gap-2 pt-2">
                        <button onClick={() => handleConnect('microsoft')} className="text-xs px-3 py-1.5 rounded-md border hover:bg-accent transition-colors">
                            Connect Microsoft
                        </button>
                        <button onClick={() => handleConnect('google')} className="text-xs px-3 py-1.5 rounded-md border hover:bg-accent transition-colors">
                            Connect Google
                        </button>
                    </div>
                </div>

                <div className="rounded-xl border bg-card p-5 space-y-2">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-900 flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-purple-600"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                        </div>
                        <h3 className="font-semibold">Secretary User</h3>
                    </div>
                    <p className="text-xs text-muted-foreground">A privileged user impersonates others via EWS headers or Google subject delegation.</p>
                    <p className="text-xs text-muted-foreground font-medium pt-1">{credentials.filter(c => c.auth_mode === 'secretary_user').length} configured</p>
                </div>

                <div className="rounded-xl border bg-card p-5 space-y-2">
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-green-100 dark:bg-green-900 flex items-center justify-center">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-green-600"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
                        </div>
                        <h3 className="font-semibold">Domain Delegation</h3>
                    </div>
                    <p className="text-xs text-muted-foreground">Admin grants org-wide access via Azure AD consent or Google domain-wide delegation.</p>
                    <p className="text-xs text-muted-foreground font-medium pt-1">{credentials.filter(c => c.auth_mode === 'domain_delegation').length} configured</p>
                </div>
            </div>

            {/* Tab Filter */}
            <div className="flex gap-1 rounded-lg bg-muted p-1 w-fit">
                {(['all', 'microsoft', 'google'] as const).map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={`px-4 py-1.5 text-sm font-medium rounded-md transition-colors ${activeTab === tab ? 'bg-background shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
                            }`}
                    >
                        {tab === 'all' ? 'All' : tab === 'microsoft' ? '🏢 Microsoft' : '🔵 Google'}
                    </button>
                ))}
            </div>

            {/* Credentials Table */}
            <div className="rounded-xl border bg-card overflow-hidden">
                <table className="w-full text-sm">
                    <thead className="bg-muted/50">
                        <tr>
                            <th className="text-left p-4 font-medium text-muted-foreground">User</th>
                            <th className="text-left p-4 font-medium text-muted-foreground">Platform</th>
                            <th className="text-left p-4 font-medium text-muted-foreground">Auth Mode</th>
                            <th className="text-left p-4 font-medium text-muted-foreground">Status</th>
                            <th className="text-left p-4 font-medium text-muted-foreground">Last Used</th>
                            <th className="text-left p-4 font-medium text-muted-foreground">Expires</th>
                            <th className="text-right p-4 font-medium text-muted-foreground">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {filtered.map(cred => (
                            <tr key={cred.id} className="hover:bg-muted/30 transition-colors">
                                <td className="p-4 font-mono text-xs">{cred.user_id}</td>
                                <td className="p-4">
                                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cred.platform === 'microsoft' ? 'text-blue-600' : 'text-red-500'
                                        }`}>
                                        {cred.platform === 'microsoft' ? '🏢' : '🔵'} {cred.platform}
                                    </span>
                                </td>
                                <td className="p-4">
                                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${AUTH_MODE_COLORS[cred.auth_mode]}`}>
                                        {AUTH_MODE_LABELS[cred.auth_mode]}
                                    </span>
                                </td>
                                <td className="p-4">
                                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${STATUS_COLORS[cred.status]}`}>
                                        {cred.status}
                                    </span>
                                </td>
                                <td className="p-4 text-xs text-muted-foreground">
                                    {cred.last_used_at ? new Date(cred.last_used_at).toLocaleString() : '—'}
                                </td>
                                <td className="p-4 text-xs text-muted-foreground">
                                    {cred.token_expires_at ? new Date(cred.token_expires_at).toLocaleString() : 'N/A'}
                                </td>
                                <td className="p-4 text-right">
                                    {cred.status === 'active' && (
                                        <button
                                            onClick={() => handleRevoke(cred.id)}
                                            className="text-xs px-3 py-1 rounded-md border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-950 transition-colors"
                                        >
                                            Revoke
                                        </button>
                                    )}
                                    {cred.status === 'expired' && cred.auth_mode === 'individual_oauth' && (
                                        <button
                                            onClick={() => handleConnect(cred.platform)}
                                            className="text-xs px-3 py-1 rounded-md border border-blue-200 text-blue-600 hover:bg-blue-50 dark:border-blue-800 dark:hover:bg-blue-950 transition-colors"
                                        >
                                            Reconnect
                                        </button>
                                    )}
                                </td>
                            </tr>
                        ))}
                        {filtered.length === 0 && (
                            <tr>
                                <td colSpan={7} className="p-8 text-center text-muted-foreground">
                                    No credentials found. Connect an email account to get started.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
