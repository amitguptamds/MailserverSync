"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RefreshCw, Trash2, Eye, AlertTriangle, Mail, Calendar, Users } from "lucide-react";

const mockDeadLetterItems = [
    { id: "dlq-1", user: "lisa@globex.com", object_type: "email", source_system: "google", source_item_id: "msg-abc123", error_message: "Gmail API rate limit exceeded", retry_count: 3, max_retries: 5, status: "pending", created_at: "2026-02-20T21:29:00Z" },
    { id: "dlq-2", user: "john@acme.com", object_type: "email", source_system: "exchange", source_item_id: "AAMkAG...", error_message: "EWS timeout after 30s", retry_count: 2, max_retries: 5, status: "pending", created_at: "2026-02-20T20:15:00Z" },
    { id: "dlq-3", user: "sarah@acme.com", object_type: "contact", source_system: "exchange", source_item_id: "AAMkBz...", error_message: "Classification API returned 500", retry_count: 5, max_retries: 5, status: "failed", created_at: "2026-02-20T18:00:00Z" },
    { id: "dlq-4", user: "mike@acme.com", object_type: "event", source_system: "exchange", source_item_id: "AAMkCx...", error_message: "CRM connector: Connection refused", retry_count: 1, max_retries: 5, status: "pending", created_at: "2026-02-20T19:45:00Z" },
];

const statusColors: Record<string, string> = {
    pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    failed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
    resolved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
};

const objectIcons: Record<string, React.ElementType> = {
    email: Mail,
    contact: Users,
    event: Calendar,
};

export default function DeadLetterPage() {
    const [filterStatus, setFilterStatus] = useState("all");
    const filtered = mockDeadLetterItems.filter((item) =>
        filterStatus === "all" || item.status === filterStatus
    );

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Dead Letter Queue</h1>
                    <p className="text-muted-foreground">Review and retry failed synchronization items</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="gap-2">
                        <RefreshCw className="h-4 w-4" />
                        Retry All Pending
                    </Button>
                </div>
            </div>

            {/* Summary */}
            <div className="grid gap-4 sm:grid-cols-3">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Pending</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-amber-600">
                            {mockDeadLetterItems.filter((i) => i.status === "pending").length}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Failed (Max Retries)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">
                            {mockDeadLetterItems.filter((i) => i.status === "failed").length}
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Resolved</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">0</div>
                    </CardContent>
                </Card>
            </div>

            {/* Dead Letter Table */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-5 w-5 text-amber-500" />
                            Failed Items
                        </CardTitle>
                        <Select value={filterStatus} onValueChange={setFilterStatus}>
                            <SelectTrigger className="w-[130px]">
                                <SelectValue placeholder="Status" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All</SelectItem>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="failed">Failed</SelectItem>
                                <SelectItem value="resolved">Resolved</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>User</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Source</TableHead>
                                <TableHead>Error</TableHead>
                                <TableHead>Retries</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead>Time</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.map((item) => {
                                const ObjectIcon = objectIcons[item.object_type] || Mail;
                                return (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">{item.user}</TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-1">
                                                <ObjectIcon className="h-4 w-4 text-muted-foreground" />
                                                <span className="capitalize">{item.object_type}</span>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className="capitalize">{item.source_system}</Badge>
                                        </TableCell>
                                        <TableCell className="max-w-[250px]">
                                            <p className="truncate text-sm text-destructive">{item.error_message}</p>
                                        </TableCell>
                                        <TableCell>
                                            <span className={item.retry_count >= item.max_retries ? "text-red-600 font-medium" : ""}>
                                                {item.retry_count}/{item.max_retries}
                                            </span>
                                        </TableCell>
                                        <TableCell>
                                            <Badge className={statusColors[item.status]}>{item.status}</Badge>
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground">
                                            {new Date(item.created_at).toLocaleString()}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <Button variant="ghost" size="icon" title="View Details"><Eye className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" title="Retry"><RefreshCw className="h-4 w-4" /></Button>
                                                <Button variant="ghost" size="icon" title="Discard" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
    );
}
