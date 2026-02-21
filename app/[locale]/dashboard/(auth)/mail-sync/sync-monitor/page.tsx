"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RefreshCw, Play, CheckCircle2, XCircle, Clock, AlertTriangle, Mail, Calendar, Users } from "lucide-react";

const mockSyncLogs = [
    { id: "sl-1", user: "john@acme.com", object_type: "email", source_system: "exchange", status: "success", items_synced: 12, duration_ms: 3200, created_at: "2026-02-20T21:30:00Z" },
    { id: "sl-2", user: "sarah@acme.com", object_type: "email", source_system: "exchange", status: "success", items_synced: 5, duration_ms: 1800, created_at: "2026-02-20T21:30:00Z" },
    { id: "sl-3", user: "john@acme.com", object_type: "contact", source_system: "exchange", status: "success", items_synced: 2, duration_ms: 900, created_at: "2026-02-20T21:30:00Z" },
    { id: "sl-4", user: "lisa@globex.com", object_type: "email", source_system: "google", status: "failed", items_synced: 0, duration_ms: 5100, created_at: "2026-02-20T21:29:00Z" },
    { id: "sl-5", user: "john@acme.com", object_type: "event", source_system: "exchange", status: "success", items_synced: 3, duration_ms: 1200, created_at: "2026-02-20T21:28:00Z" },
    { id: "sl-6", user: "sarah@acme.com", object_type: "contact", source_system: "exchange", status: "skipped", items_synced: 0, duration_ms: 400, created_at: "2026-02-20T21:28:00Z" },
];

const statusConfig: Record<string, { icon: React.ElementType; color: string }> = {
    success: { icon: CheckCircle2, color: "text-emerald-500" },
    failed: { icon: XCircle, color: "text-red-500" },
    skipped: { icon: AlertTriangle, color: "text-amber-500" },
    running: { icon: RefreshCw, color: "text-blue-500" },
};

const objectIcons: Record<string, React.ElementType> = {
    email: Mail,
    contact: Users,
    event: Calendar,
};

export default function SyncMonitorPage() {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Sync Monitor</h1>
                    <p className="text-muted-foreground">Real-time sync status, logs, and performance metrics</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" className="gap-2">
                        <RefreshCw className="h-4 w-4" />
                        Refresh
                    </Button>
                    <Button className="gap-2">
                        <Play className="h-4 w-4" />
                        Trigger Sync
                    </Button>
                </div>
            </div>

            {/* Summary Stats */}
            <div className="grid gap-4 sm:grid-cols-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Total Synced</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-emerald-600">22</div>
                        <p className="text-xs text-muted-foreground">Last 24 hours</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Failed</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">1</div>
                        <p className="text-xs text-muted-foreground">Needs attention</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Avg Duration</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">2.1s</div>
                        <p className="text-xs text-muted-foreground">Per sync batch</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Next Sync</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-1 text-2xl font-bold">
                            <Clock className="h-5 w-5" />
                            <span>2:30</span>
                        </div>
                        <p className="text-xs text-muted-foreground">Minutes remaining</p>
                    </CardContent>
                </Card>
            </div>

            {/* Sync Logs Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Recent Sync Activity</CardTitle>
                    <CardDescription>Latest synchronization results across all users</CardDescription>
                </CardHeader>
                <CardContent>
                    <Tabs defaultValue="all">
                        <TabsList>
                            <TabsTrigger value="all">All</TabsTrigger>
                            <TabsTrigger value="email">Emails</TabsTrigger>
                            <TabsTrigger value="contact">Contacts</TabsTrigger>
                            <TabsTrigger value="event">Events</TabsTrigger>
                        </TabsList>
                        <TabsContent value="all" className="mt-4">
                            <SyncLogTable logs={mockSyncLogs} />
                        </TabsContent>
                        <TabsContent value="email" className="mt-4">
                            <SyncLogTable logs={mockSyncLogs.filter((l) => l.object_type === "email")} />
                        </TabsContent>
                        <TabsContent value="contact" className="mt-4">
                            <SyncLogTable logs={mockSyncLogs.filter((l) => l.object_type === "contact")} />
                        </TabsContent>
                        <TabsContent value="event" className="mt-4">
                            <SyncLogTable logs={mockSyncLogs.filter((l) => l.object_type === "event")} />
                        </TabsContent>
                    </Tabs>
                </CardContent>
            </Card>
        </div>
    );
}

function SyncLogTable({ logs }: { logs: typeof mockSyncLogs }) {
    return (
        <Table>
            <TableHeader>
                <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Source</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Items</TableHead>
                    <TableHead>Duration</TableHead>
                    <TableHead>Time</TableHead>
                </TableRow>
            </TableHeader>
            <TableBody>
                {logs.map((log) => {
                    const StatusIcon = statusConfig[log.status]?.icon || Clock;
                    const statusColor = statusConfig[log.status]?.color || "text-muted-foreground";
                    const ObjectIcon = objectIcons[log.object_type] || Mail;

                    return (
                        <TableRow key={log.id}>
                            <TableCell className="font-medium">{log.user}</TableCell>
                            <TableCell>
                                <div className="flex items-center gap-1">
                                    <ObjectIcon className="h-4 w-4 text-muted-foreground" />
                                    <span className="capitalize">{log.object_type}</span>
                                </div>
                            </TableCell>
                            <TableCell>
                                <Badge variant="outline" className="capitalize">{log.source_system}</Badge>
                            </TableCell>
                            <TableCell>
                                <div className={`flex items-center gap-1 ${statusColor}`}>
                                    <StatusIcon className="h-4 w-4" />
                                    <span className="capitalize">{log.status}</span>
                                </div>
                            </TableCell>
                            <TableCell>{log.items_synced}</TableCell>
                            <TableCell>{(log.duration_ms / 1000).toFixed(1)}s</TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                                {new Date(log.created_at).toLocaleTimeString()}
                            </TableCell>
                        </TableRow>
                    );
                })}
            </TableBody>
        </Table>
    );
}
