import React from "react";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { hasLocale } from "next-intl";
import { cookies } from "next/headers";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "next-themes";
import GoogleAnalyticsInit from "@/lib/ga";
import { fontVariables } from "@/lib/fonts";
import NextTopLoader from "nextjs-toploader";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";

import { ActiveThemeProvider } from "@/components/active-theme";
import { DEFAULT_THEME } from "@/lib/themes";
import { Toaster } from "@/components/ui/sonner";

export function generateStaticParams() {
    return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
    children,
    params
}: Readonly<{
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
}>) {
    const { locale } = await params;

    if (!hasLocale(routing.locales, locale)) {
        notFound();
    }

    setRequestLocale(locale);

    const messages = await getMessages();

    const cookieStore = await cookies();
    const themeSettings = {
        preset: (cookieStore.get("theme_preset")?.value ?? DEFAULT_THEME.preset) as any,
        scale: (cookieStore.get("theme_scale")?.value ?? DEFAULT_THEME.scale) as any,
        radius: (cookieStore.get("theme_radius")?.value ?? DEFAULT_THEME.radius) as any,
        contentLayout: (cookieStore.get("theme_content_layout")?.value ??
            DEFAULT_THEME.contentLayout) as any
    };

    const bodyAttributes = Object.fromEntries(
        Object.entries(themeSettings)
            .filter(([_, value]) => value)
            .map(([key, value]) => [`data-theme-${key.replace(/([A-Z])/g, "-$1").toLowerCase()}`, value])
    );

    const direction = locale === "ar" ? "rtl" : "ltr";

    return (
        <html lang={locale} dir={direction} suppressHydrationWarning>
            <body
                suppressHydrationWarning
                className={cn("bg-background group/layout font-sans", fontVariables)}
                {...bodyAttributes}>
                <NextIntlClientProvider messages={messages}>
                    <ThemeProvider
                        attribute="class"
                        defaultTheme="light"
                        enableSystem
                        disableTransitionOnChange>
                        <ActiveThemeProvider initialTheme={themeSettings}>
                            {children}
                            <Toaster position="top-center" richColors />
                            <NextTopLoader color="var(--primary)" showSpinner={false} height={2} shadow-sm="none" />
                            {process.env.NODE_ENV === "production" ? <GoogleAnalyticsInit /> : null}
                        </ActiveThemeProvider>
                    </ThemeProvider>
                </NextIntlClientProvider>
            </body>
        </html>
    );
}

