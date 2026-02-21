"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Edit2, Trash2, ToggleLeft, ToggleRight, ShieldOff } from "lucide-react";

const mockExclusions = [
    { id: "e-1", scope: "tenant", rule_type: "domain", pattern: "noreply.com", object_type: "email", user_id: null, enabled: true },
    { id: "e-2", scope: "tenant", rule_type: "subject_keyword", pattern: "unsubscribe", object_type: "email", user_id: null, enabled: true },
    { id: "e-3", scope: "user", rule_type: "address", pattern: "newsletter@spam.com", object_type: "email", user_id: "john@acme.com", enabled: true },
    { id: "e-4", scope: "tenant", rule_type: "category", pattern: "Internal", object_type: "contact", user_id: null, enabled: false },
    { id: "e-5", scope: "tenant", rule_type: "domain", pattern: "internal.company.com", object_type: "all", user_id: null, enabled: true },
];

const ruleTypeColors: Record<string, string> = {
    address: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    domain: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    subject_keyword: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    category: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
    label: "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400",
};

export default function ExclusionRulesPage() {
    const [search, setSearch] = useState("");
    const [filterScope, setFilterScope] = useState("all");

    const filtered = mockExclusions.filter((e) => {
        const matchesSearch = e.pattern.toLowerCase().includes(search.toLowerCase());
        const matchesScope = filterScope === "all" || e.scope === filterScope;
        return matchesSearch && matchesScope;
    });

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Exclusion Rules</h1>
                    <p className="text-muted-foreground">Define addresses, domains, and patterns to exclude from sync</p>
                </div>
                <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add Exclusion
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <div className="flex items-center gap-4">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input placeholder="Search exclusions..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
                        </div>
                        <Select value={filterScope} onValueChange={setFilterScope}>
                            <SelectTrigger className="w-[150px]">
                                <SelectValue placeholder="Filter scope" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Scopes</SelectItem>
                                <SelectItem value="tenant">Tenant-wide</SelectItem>
                                <SelectItem value="user">Per-user</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Scope</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Pattern</TableHead>
                                <TableHead>Object</TableHead>
                                <TableHead>User</TableHead>
                                <TableHead>Enabled</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.map((rule) => (
                                <TableRow key={rule.id}>
                                    <TableCell>
                                        <Badge variant={rule.scope === "tenant" ? "default" : "secondary"}>
                                            {rule.scope === "tenant" ? "Tenant" : "User"}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <Badge className={ruleTypeColors[rule.rule_type]}>{rule.rule_type.replace('_', ' ')}</Badge>
                                    </TableCell>
                                    <TableCell>
                                        <code className="rounded bg-muted px-2 py-0.5 text-xs">{rule.pattern}</code>
                                    </TableCell>
                                    <TableCell className="capitalize">{rule.object_type}</TableCell>
                                    <TableCell className="text-sm text-muted-foreground">{rule.user_id || "—"}</TableCell>
                                    <TableCell>
                                        {rule.enabled ? (
                                            <ToggleRight className="h-5 w-5 text-emerald-500" />
                                        ) : (
                                            <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                                        )}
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
