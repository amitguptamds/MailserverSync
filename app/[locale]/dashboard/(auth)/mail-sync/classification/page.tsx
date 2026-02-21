"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Save, TestTube, CheckCircle2, XCircle, Mail, Calendar, Users, Shield } from "lucide-react";

const mockConfig = {
    email: { url: "https://api.classification.example.com/v1/emails", auth: "Bearer sk-email-***", status: "connected", lastTest: "2026-02-20T20:00:00Z" },
    contact: { url: "https://api.classification.example.com/v1/contacts", auth: "Bearer sk-contact-***", status: "connected", lastTest: "2026-02-20T20:00:00Z" },
    event: { url: "https://api.classification.example.com/v1/events", auth: "Bearer sk-event-***", status: "error", lastTest: "2026-02-20T19:30:00Z" },
};

const objectMeta: Record<string, { icon: React.ElementType; label: string; description: string }> = {
    email: { icon: Mail, label: "Email Classification API", description: "Classify incoming/outgoing emails to determine sync action and CRM mapping" },
    contact: { icon: Users, label: "Contact Classification API", description: "Evaluate contacts for CRM sync eligibility and entity matching" },
    event: { icon: Calendar, label: "Event Classification API", description: "Process calendar events for meeting logging and attendee routing" },
};

export default function ClassificationPage() {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">Classification APIs</h1>
                    <p className="text-muted-foreground">Configure external classification APIs for each object type</p>
                </div>
            </div>

            <Tabs defaultValue="email">
                <TabsList className="grid w-full grid-cols-3">
                    <TabsTrigger value="email" className="gap-2"><Mail className="h-4 w-4" />Emails</TabsTrigger>
                    <TabsTrigger value="contact" className="gap-2"><Users className="h-4 w-4" />Contacts</TabsTrigger>
                    <TabsTrigger value="event" className="gap-2"><Calendar className="h-4 w-4" />Events</TabsTrigger>
                </TabsList>

                {Object.entries(mockConfig).map(([key, config]) => {
                    const meta = objectMeta[key];
                    return (
                        <TabsContent key={key} value={key} className="mt-6 space-y-4">
                            <Card>
                                <CardHeader>
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <meta.icon className="h-6 w-6 text-primary" />
                                            <div>
                                                <CardTitle>{meta.label}</CardTitle>
                                                <CardDescription>{meta.description}</CardDescription>
                                            </div>
                                        </div>
                                        <Badge
                                            className={config.status === "connected"
                                                ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                                                : "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
                                            }
                                        >
                                            {config.status === "connected" ? (
                                                <><CheckCircle2 className="mr-1 h-3 w-3" />Connected</>
                                            ) : (
                                                <><XCircle className="mr-1 h-3 w-3" />Error</>
                                            )}
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="space-y-2">
                                        <Label>API Endpoint URL</Label>
                                        <Input defaultValue={config.url} placeholder="https://api.example.com/v1/classify" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Authorization Header</Label>
                                        <Input defaultValue={config.auth} type="password" placeholder="Bearer your-api-key" />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Custom Headers (JSON)</Label>
                                        <Input defaultValue='{"X-Tenant-Id": "{{tenantId}}"}' placeholder='{"key": "value"}' />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Timeout (ms)</Label>
                                        <Input defaultValue="10000" type="number" />
                                    </div>
                                    <div className="flex items-center gap-2 pt-4">
                                        <Button className="gap-2"><Save className="h-4 w-4" />Save Configuration</Button>
                                        <Button variant="outline" className="gap-2"><TestTube className="h-4 w-4" />Test Connection</Button>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Last tested: {new Date(config.lastTest).toLocaleString()}
                                    </p>
                                </CardContent>
                            </Card>

                            <Card>
                                <CardHeader>
                                    <CardTitle className="text-base flex items-center gap-2">
                                        <Shield className="h-4 w-4" />
                                        Fallback Behavior
                                    </CardTitle>
                                    <CardDescription>Configure what happens when the classification API is unavailable</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="space-y-2">
                                        <Label>On API Failure</Label>
                                        <div className="flex gap-2">
                                            <Button variant="outline" size="sm" className="border-primary text-primary">Skip Item</Button>
                                            <Button variant="outline" size="sm">Process (No Classification)</Button>
                                            <Button variant="outline" size="sm">Queue for Retry</Button>
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Circuit Breaker Threshold</Label>
                                        <Input defaultValue="5" type="number" />
                                        <p className="text-xs text-muted-foreground">Number of consecutive failures before opening circuit</p>
                                    </div>
                                </CardContent>
                            </Card>
                        </TabsContent>
                    );
                })}
            </Tabs>
        </div>
    );
}
