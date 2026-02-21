"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, Edit2, Trash2, ToggleLeft, ToggleRight, Mail, Calendar } from "lucide-react";

const mockUsers = [
    { id: "u-1", email: "john@acme.com", display_name: "John Smith", role: "admin", sync_enabled: true, exchange_mailbox_address: "john@acme.com", exchange_delegate_granted: true, google_user_email: null, monitored_folders: ["Inbox", "SentItems"] },
    { id: "u-2", email: "sarah@acme.com", display_name: "Sarah Johnson", role: "user", sync_enabled: true, exchange_mailbox_address: "sarah@acme.com", exchange_delegate_granted: true, google_user_email: null, monitored_folders: ["Inbox"] },
    { id: "u-3", email: "mike@acme.com", display_name: "Mike Chen", role: "user", sync_enabled: false, exchange_mailbox_address: "mike@acme.com", exchange_delegate_granted: false, google_user_email: null, monitored_folders: ["Inbox"] },
    { id: "u-4", email: "lisa@globex.com", display_name: "Lisa Park", role: "admin", sync_enabled: true, exchange_mailbox_address: null, google_user_email: "lisa@globex.com", monitored_folders: ["INBOX", "SENT"] },
];

const roleColors: Record<string, string> = {
    admin: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    user: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    superadmin: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
};

export default function UsersPage() {
    const [search, setSearch] = useState("");
    const filtered = mockUsers.filter((u) =>
        u.display_name.toLowerCase().includes(search.toLowerCase()) ||
        u.email.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">User Management</h1>
                    <p className="text-muted-foreground">Manage users, mailbox mappings, and sync preferences</p>
                </div>
                <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add User
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input placeholder="Search users..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>User</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead>Platform</TableHead>
                                <TableHead>Delegate</TableHead>
                                <TableHead>Sync</TableHead>
                                <TableHead>Folders</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.map((user) => (
                                <TableRow key={user.id}>
                                    <TableCell>
                                        <div>
                                            <div className="font-medium">{user.display_name}</div>
                                            <div className="text-xs text-muted-foreground">{user.email}</div>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Badge className={roleColors[user.role]}>{user.role}</Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-1">
                                            {user.exchange_mailbox_address && <Mail className="h-4 w-4 text-blue-500" title="Exchange" />}
                                            {user.google_user_email && <Calendar className="h-4 w-4 text-red-500" title="Google" />}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {user.exchange_delegate_granted ? (
                                            <Badge variant="outline" className="text-emerald-600">Granted</Badge>
                                        ) : (
                                            <Badge variant="outline" className="text-muted-foreground">Pending</Badge>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {user.sync_enabled ? (
                                            <ToggleRight className="h-5 w-5 text-emerald-500" />
                                        ) : (
                                            <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap gap-1">
                                            {user.monitored_folders.map((f) => (
                                                <Badge key={f} variant="secondary" className="text-xs">{f}</Badge>
                                            ))}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <Button variant="ghost" size="icon"><Edit2 className="h-4 w-4" /></Button>
                                            <Button variant="ghost" size="icon" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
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
