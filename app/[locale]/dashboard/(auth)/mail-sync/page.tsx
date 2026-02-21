import { generateMeta } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Mail, Users, RefreshCw, ShieldAlert, ArrowUpRight, Clock, CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";

export async function generateMetadata() {
    return generateMeta({
        title: "Mail Sync — Overview",
        description: "MailserverSync synchronization dashboard",
        canonical: "/mail-sync"
    });
}

const statCards = [
    { title: "Active Tenants", value: "—", icon: Users, href: "/dashboard/mail-sync/tenants", color: "text-blue-500" },
    { title: "Sync-Enabled Users", value: "—", icon: Mail, href: "/dashboard/mail-sync/users", color: "text-green-500" },
    { title: "Synced Today", value: "—", icon: CheckCircle2, href: "/dashboard/mail-sync/sync-monitor", color: "text-emerald-500" },
    { title: "Failed Items", value: "—", icon: XCircle, href: "/dashboard/mail-sync/dead-letter", color: "text-red-500" },
];

const quickLinks = [
    { title: "Tenant Management", description: "Configure tenants, credentials, and classification APIs", href: "/dashboard/mail-sync/tenants", icon: Users },
    { title: "User Management", description: "Manage users, mailbox mappings, and sync preferences", href: "/dashboard/mail-sync/users", icon: Mail },
    { title: "Sync Monitor", description: "Real-time sync status, logs, and performance metrics", href: "/dashboard/mail-sync/sync-monitor", icon: RefreshCw },
    { title: "Routing Rules", description: "Email routing patterns for entity mapping", href: "/dashboard/mail-sync/routing-rules", icon: ArrowUpRight },
    { title: "Exclusion Rules", description: "Define addresses, domains, and keywords to skip", href: "/dashboard/mail-sync/exclusion-rules", icon: ShieldAlert },
    { title: "Dead Letter Queue", description: "Review and retry failed sync items", href: "/dashboard/mail-sync/dead-letter", icon: XCircle },
];

export default function MailSyncDashboard() {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight">MailserverSync</h1>
                    <p className="text-muted-foreground">Multi-tenant email & calendar synchronization platform</p>
                </div>
                <Badge variant="outline" className="gap-1">
                    <Clock className="h-3 w-3" />
                    <span>Last sync: —</span>
                </Badge>
            </div>

            {/* Stat Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {statCards.map((stat) => (
                    <Link key={stat.title} href={stat.href}>
                        <Card className="cursor-pointer transition-shadow hover:shadow-md">
                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
                                <stat.icon className={`h-4 w-4 ${stat.color}`} />
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{stat.value}</div>
                            </CardContent>
                        </Card>
                    </Link>
                ))}
            </div>

            {/* Quick Links */}
            <div>
                <h2 className="mb-4 text-lg font-semibold">Quick Access</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {quickLinks.map((link) => (
                        <Link key={link.title} href={link.href}>
                            <Card className="cursor-pointer transition-all hover:shadow-md hover:border-primary/50">
                                <CardHeader className="pb-2">
                                    <div className="flex items-center gap-2">
                                        <link.icon className="h-5 w-5 text-primary" />
                                        <CardTitle className="text-base">{link.title}</CardTitle>
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <CardDescription>{link.description}</CardDescription>
                                </CardContent>
                            </Card>
                        </Link>
                    ))}
                </div>
            </div>
        </div>
    );
}
