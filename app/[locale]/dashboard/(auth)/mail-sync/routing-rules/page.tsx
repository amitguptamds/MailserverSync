"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, Edit2, Trash2, ToggleLeft, ToggleRight, ArrowUpDown } from "lucide-react";

const mockRules = [
    { id: "r-1", name: "Acme Domain Match", rule_type: "domain_match", pattern: "acme.com", match_field: "from", target_entity_type: "account", priority: 10, enabled: true },
    { id: "r-2", name: "Sales Alias Route", rule_type: "alias_match", pattern: "sales@company.com", match_field: "to", target_entity_type: "deal", priority: 20, enabled: true },
    { id: "r-3", name: "Support Regex", rule_type: "regex", pattern: "^support\\+.*@company\\.com$", match_field: "to", target_entity_type: "ticket", priority: 30, enabled: true },
    { id: "r-4", name: "VIP Contact", rule_type: "contact_match", pattern: "ceo@bigclient.com", match_field: "from", target_entity_type: "contact", priority: 5, enabled: false },
];

const ruleTypeColors: Record<string, string> = {
    domain_match: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
    alias_match: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
    regex: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
    contact_match: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
};

export default function RoutingRulesPage() {
    const [search, setSearch] = useState("");
    const filtered = mockRules.filter((r) =>
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.pattern.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Routing Rules</h1>
                    <p className="text-muted-foreground">Define how emails and objects are routed to CRM entities</p>
                </div>
                <Button className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add Rule
                </Button>
            </div>

            <Card>
                <CardHeader>
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input placeholder="Search rules..." className="pl-10" value={search} onChange={(e) => setSearch(e.target.value)} />
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-8">
                                    <ArrowUpDown className="h-4 w-4" />
                                </TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Pattern</TableHead>
                                <TableHead>Match Field</TableHead>
                                <TableHead>Target</TableHead>
                                <TableHead>Enabled</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.sort((a, b) => a.priority - b.priority).map((rule) => (
                                <TableRow key={rule.id}>
                                    <TableCell className="text-muted-foreground text-sm">{rule.priority}</TableCell>
                                    <TableCell className="font-medium">{rule.name}</TableCell>
                                    <TableCell>
                                        <Badge className={ruleTypeColors[rule.rule_type]}>{rule.rule_type.replace('_', ' ')}</Badge>
                                    </TableCell>
                                    <TableCell>
                                        <code className="rounded bg-muted px-2 py-0.5 text-xs">{rule.pattern}</code>
                                    </TableCell>
                                    <TableCell className="capitalize">{rule.match_field}</TableCell>
                                    <TableCell>
                                        <Badge variant="outline">{rule.target_entity_type}</Badge>
                                    </TableCell>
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
