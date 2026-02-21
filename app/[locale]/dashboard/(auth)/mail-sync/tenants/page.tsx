"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, Settings, Trash2, Edit2, ToggleLeft, ToggleRight } from "lucide-react";

// Mock tenant data for UI development
const mockTenants = [
    { id: "t-1", name: "Acme Corporation", slug: "acme", status: "active", mail_platform: "exchange", sync_enabled: true, sync_interval_seconds: 300, users_count: 25, created_at: "2026-01-15" },
    { id: "t-2", name: "Globex Inc", slug: "globex", status: "active", mail_platform: "google", sync_enabled: true, sync_interval_seconds: 600, users_count: 12, created_at: "2026-02-01" },
    { id: "t-3", name: "Startup.io", slug: "startup", status: "inactive", mail_platform: "both", sync_enabled: false, sync_interval_seconds: 300, users_count: 5, created_at: "2026-02-10" },
    { id: "t-4", name: "Enterprise Ltd", slug: "enterprise", status: "suspended", mail_platform: "exchange", sync_enabled: false, sync_interval_seconds: 900, users_count: 50, created_at: "2025-12-20" },
];

const statusColors: Record<string, string> = {
    active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    inactive: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-400",
    suspended: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
};

const platformLabels: Record<string, string> = {
    exchange: "Exchange",
    google: "Google",
    both: "Exchange + Google",
};

export default function TenantsPage() {
    const [search, setSearch] = useState("");
    const filtered = mockTenants.filter((t) =>
        t.name.toLowerCase().includes(search.toLowerCase()) ||
        t.slug.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Tenant Management</h1>
                    <p className="text-muted-foreground">Manage tenants, credentials, and sync configuration</p>
                </div>
                <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add Tenant
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                placeholder="Search tenants..."
                                className="pl-10"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Tenant</TableHead>
                                <TableHead>Platform</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Sync</TableHead>
                                <TableHead>Interval</TableHead>
                                <TableHead>Users</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.map((tenant) => (
                                <TableRow key={tenant.id}>
                                    <TableCell>
                                        <div>
                                            <div className="font-medium">{tenant.name}</div>
                                            <div className="text-xs text-muted-foreground">{tenant.slug}</div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="outline">{platformLabels[tenant.mail_platform] || tenant.mail_platform}</Badge>
                                    </TableCell>
                                    <TableCell>
                                        <Badge className={statusColors[tenant.status]}>{tenant.status}</Badge>
                                    </TableCell>
                                    <TableCell>
                                        {tenant.sync_enabled ? (
                                            <ToggleRight className="h-5 w-5 text-emerald-500" />
                                        ) : (
                                            <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                                        )}
                                    </TableCell>
                                    <TableCell className="text-sm">{tenant.sync_interval_seconds}s</TableCell>
                                    <TableCell>{tenant.users_count}</TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <Button variant="ghost" size="icon" title="Edit">
                                                <Edit2 className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" title="Settings">
                                                <Settings className="h-4 w-4" />
                                            </Button>
                                            <Button variant="ghost" size="icon" title="Delete" className="text-destructive">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
