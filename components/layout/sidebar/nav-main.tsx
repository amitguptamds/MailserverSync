"use client";

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar
} from "@/components/ui/sidebar";
import {
  ActivityIcon,
  ArchiveRestoreIcon,
  BadgeDollarSignIcon,
  BrainCircuitIcon,
  BrainIcon,
  Building2Icon,
  CalendarIcon,
  ChartBarDecreasingIcon,
  ChartPieIcon,
  ChevronRight,
  ClipboardCheckIcon,
  ClipboardMinusIcon,
  ComponentIcon,
  CookieIcon,
  FingerprintIcon,
  FolderDotIcon,
  FolderIcon,
  GaugeIcon,
  GraduationCapIcon,
  ImagesIcon,
  KeyIcon,
  MailIcon,
  MessageSquareIcon,
  ProportionsIcon,
  SettingsIcon,
  ShoppingBagIcon,
  SquareCheckIcon,
  SquareKanbanIcon,
  StickyNoteIcon,
  UserIcon,
  UsersIcon,
  WalletMinimalIcon,
  type LucideIcon,
  GithubIcon,
  RedoDotIcon,
  BrushCleaningIcon,
  CreditCardIcon,
  SpeechIcon,
  MessageSquareHeartIcon,
  BookAIcon,
  PuzzleIcon
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { usePathname } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";
import { useTranslations } from "next-intl";

type NavGroup = {
  groupKey: string;
  items: NavItem;
};

type NavItem = {
  titleKey: string;
  translationNamespace: string;
  href: string;
  icon?: LucideIcon;
  isComing?: boolean;
  isDataBadge?: string;
  isNew?: boolean;
  newTab?: boolean;
  items?: NavItem;
}[];

const navItemsConfig: NavGroup[] = [
  {
    groupKey: "dashboards",
    items: [
      {
        titleKey: "classicDashboard",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/default",
        icon: ChartPieIcon
      },
      {
        titleKey: "ecommerce",
        translationNamespace: "sidebar.dashboards",
        href: "#",
        icon: ShoppingBagIcon,
        items: [
          { titleKey: "dashboard", translationNamespace: "sidebar.dashboards", href: "/dashboard/ecommerce" },
          { titleKey: "productList", translationNamespace: "sidebar.dashboards", href: "/dashboard/pages/products" },
          { titleKey: "productDetail", translationNamespace: "sidebar.dashboards", href: "/dashboard/pages/products/1" },
          { titleKey: "addProduct", translationNamespace: "sidebar.dashboards", href: "/dashboard/pages/products/create" },
          { titleKey: "orderList", translationNamespace: "sidebar.dashboards", href: "/dashboard/pages/orders" },
          { titleKey: "orderDetail", translationNamespace: "sidebar.dashboards", href: "/dashboard/pages/orders/detail" }
        ]
      },
      {
        titleKey: "paymentDashboard",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/payment",
        icon: CreditCardIcon,
        items: [
          { titleKey: "dashboard", translationNamespace: "sidebar.dashboards", href: "/dashboard/payment" },
          { titleKey: "transactions", translationNamespace: "sidebar.dashboards", href: "/dashboard/payment/transactions" }
        ]
      },
      {
        titleKey: "hotelDashboard",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/hotel",
        icon: Building2Icon,
        items: [
          { titleKey: "dashboard", translationNamespace: "sidebar.dashboards", href: "/dashboard/hotel" },
          { titleKey: "bookings", translationNamespace: "sidebar.dashboards", href: "/dashboard/hotel/bookings" }
        ]
      },
      {
        titleKey: "projectManagement",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/project-management",
        icon: FolderDotIcon,
        items: [
          { titleKey: "dashboard", translationNamespace: "sidebar.dashboards", href: "/dashboard/project-management" },
          { titleKey: "projectList", translationNamespace: "sidebar.dashboards", href: "/dashboard/project-list" }
        ]
      },
      { titleKey: "sales", translationNamespace: "sidebar.dashboards", href: "/dashboard/sales", icon: BadgeDollarSignIcon },
      { titleKey: "crm", translationNamespace: "sidebar.dashboards", href: "/dashboard/crm", icon: ChartBarDecreasingIcon },
      {
        titleKey: "websiteAnalytics",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/website-analytics",
        icon: GaugeIcon
      },
      {
        titleKey: "fileManager",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/file-manager",
        icon: FolderIcon
      },
      { titleKey: "crypto", translationNamespace: "sidebar.dashboards", href: "/dashboard/crypto", icon: WalletMinimalIcon },
      { titleKey: "academySchool", translationNamespace: "sidebar.dashboards", href: "/dashboard/academy", icon: GraduationCapIcon },
      { titleKey: "hospitalManagement", translationNamespace: "sidebar.dashboards", href: "/dashboard/hospital-management", icon: ActivityIcon },
      {
        titleKey: "financeDashboard",
        translationNamespace: "sidebar.dashboards",
        href: "/dashboard/finance",
        icon: WalletMinimalIcon
      }
    ]
  },
  {
    groupKey: "apps",
    items: [
      {
        titleKey: "kanban",
        translationNamespace: "sidebar.apps",
        href: "/dashboard/apps/kanban",
        icon: SquareKanbanIcon
      },
      { titleKey: "notes", translationNamespace: "sidebar.apps", href: "/dashboard/apps/notes", icon: StickyNoteIcon, isDataBadge: "8" },
      { titleKey: "chats", translationNamespace: "sidebar.apps", href: "/dashboard/apps/chat", icon: MessageSquareIcon, isDataBadge: "5" },
      {
        titleKey: "socialMedia",
        translationNamespace: "sidebar.apps",
        href: "/dashboard/apps/social-media",
        icon: MessageSquareHeartIcon,
        isNew: true
      },
      { titleKey: "mail", translationNamespace: "sidebar.apps", href: "/dashboard/apps/mail", icon: MailIcon },
      {
        titleKey: "todoListApp",
        translationNamespace: "sidebar.apps",
        href: "/dashboard/apps/todo-list-app",
        icon: SquareCheckIcon
      },
      {
        titleKey: "tasks",
        translationNamespace: "sidebar.apps",
        href: "/dashboard/apps/tasks",
        icon: ClipboardCheckIcon
      },
      { titleKey: "calendar", translationNamespace: "sidebar.apps", href: "/dashboard/apps/calendar", icon: CalendarIcon },
      {
        titleKey: "fileManager",
        translationNamespace: "sidebar.apps",
        href: "/dashboard/apps/file-manager",
        icon: ArchiveRestoreIcon,
        isNew: true
      },
      { titleKey: "apiKeys", translationNamespace: "sidebar.apps", href: "/dashboard/apps/api-keys", icon: KeyIcon },
      { titleKey: "posApp", translationNamespace: "sidebar.apps", href: "/dashboard/apps/pos-system", icon: CookieIcon },
      { titleKey: "courses", translationNamespace: "sidebar.apps", href: "/dashboard/apps/courses", icon: BookAIcon, isNew: true }
    ]
  },
  {
    groupKey: "aiApps",
    items: [
      { titleKey: "aiChat", translationNamespace: "sidebar.aiApps", href: "/dashboard/apps/ai-chat", icon: BrainIcon },
      {
        titleKey: "aiChatV2",
        translationNamespace: "sidebar.aiApps",
        href: "/dashboard/apps/ai-chat-v2",
        icon: BrainCircuitIcon,
        isNew: true
      },
      {
        titleKey: "imageGenerator",
        translationNamespace: "sidebar.aiApps",
        href: "/dashboard/apps/ai-image-generator",
        icon: ImagesIcon
      },
      {
        titleKey: "textToSpeech",
        translationNamespace: "sidebar.aiApps",
        href: "/dashboard/apps/text-to-speech",
        icon: SpeechIcon,
        isComing: true
      }
    ]
  },
  {
    groupKey: "pages",
    items: [
      {
        titleKey: "usersList",
        translationNamespace: "sidebar.pages",
        href: "/dashboard/pages/users",
        icon: UsersIcon
      },
      {
        titleKey: "profile",
        translationNamespace: "sidebar.pages",
        href: "/dashboard/pages/profile",
        icon: UserIcon
      },
      {
        titleKey: "profileV2",
        translationNamespace: "sidebar.pages",
        href: "/dashboard/pages/user-profile",
        icon: UserIcon
      },
      {
        titleKey: "onboardingFlow",
        translationNamespace: "sidebar.pages",
        href: "/dashboard/pages/onboarding-flow",
        icon: RedoDotIcon
      },
      {
        titleKey: "emptyStates",
        translationNamespace: "sidebar.pages",
        href: "/dashboard/pages/empty-states/01",
        icon: BrushCleaningIcon,
        items: [
          { titleKey: "emptyStates01", translationNamespace: "sidebar.pages", href: "/dashboard/pages/empty-states/01" },
          { titleKey: "emptyStates02", translationNamespace: "sidebar.pages", href: "/dashboard/pages/empty-states/02" },
          { titleKey: "emptyStates03", translationNamespace: "sidebar.pages", href: "/dashboard/pages/empty-states/03" }
        ]
      },
      {
        titleKey: "settings",
        translationNamespace: "sidebar.pages",
        href: "/dashboard/pages/settings",
        icon: SettingsIcon,
        items: [
          { titleKey: "profile", translationNamespace: "sidebar.pages", href: "/dashboard/pages/settings" },
          { titleKey: "account", translationNamespace: "sidebar.pages", href: "/dashboard/pages/settings/account" },
          { titleKey: "billing", translationNamespace: "common", href: "/dashboard/pages/settings/billing" },
          { titleKey: "appearance", translationNamespace: "sidebar.pages", href: "/dashboard/pages/settings/appearance" },
          { titleKey: "notifications", translationNamespace: "common", href: "/dashboard/pages/settings/notifications" },
          { titleKey: "display", translationNamespace: "sidebar.pages", href: "/dashboard/pages/settings/display" }
        ]
      },
      {
        titleKey: "pricing",
        translationNamespace: "sidebar.pages",
        href: "#",
        icon: BadgeDollarSignIcon,
        items: [
          { titleKey: "columnPricing", translationNamespace: "sidebar.pages", href: "/dashboard/pages/pricing/column" },
          { titleKey: "tablePricing", translationNamespace: "sidebar.pages", href: "/dashboard/pages/pricing/table" },
          { titleKey: "singlePricing", translationNamespace: "sidebar.pages", href: "/dashboard/pages/pricing/single" }
        ]
      },
      {
        titleKey: "authentication",
        translationNamespace: "sidebar.pages",
        href: "/",
        icon: FingerprintIcon,
        items: [
          { titleKey: "loginV1", translationNamespace: "sidebar.pages", href: "/dashboard/login/v1" },
          { titleKey: "loginV2", translationNamespace: "sidebar.pages", href: "/dashboard/login/v2" },
          { titleKey: "registerV1", translationNamespace: "sidebar.pages", href: "/dashboard/register/v1" },
          { titleKey: "registerV2", translationNamespace: "sidebar.pages", href: "/dashboard/register/v2" },
          { titleKey: "forgotPassword", translationNamespace: "sidebar.pages", href: "/dashboard/forgot-password" }
        ]
      },
      {
        titleKey: "errorPages",
        translationNamespace: "sidebar.pages",
        href: "/",
        icon: FingerprintIcon,
        items: [
          { titleKey: "errorPages", translationNamespace: "sidebar.pages", href: "/dashboard/pages/error/404" },
          { titleKey: "errorPages", translationNamespace: "sidebar.pages", href: "/dashboard/pages/error/500" },
          { titleKey: "errorPages", translationNamespace: "sidebar.pages", href: "/dashboard/pages/error/403" }
        ]
      }
    ]
  },
  {
    groupKey: "others",
    items: [
      {
        titleKey: "widgets",
        translationNamespace: "sidebar.others",
        href: "#",
        icon: PuzzleIcon,
        items: [
          { titleKey: "fitness", translationNamespace: "sidebar.others", href: "/dashboard/widgets/fitness" },
          { titleKey: "ecommerce", translationNamespace: "sidebar.others", href: "/dashboard/widgets/ecommerce" },
          { titleKey: "analytics", translationNamespace: "sidebar.others", href: "/dashboard/widgets/analytics" }
        ]
      },
      {
        titleKey: "downloadShadcnUIKit",
        translationNamespace: "sidebar.others",
        href: "/pricing",
        icon: ClipboardMinusIcon,
        newTab: true
      },
      {
        titleKey: "components",
        translationNamespace: "sidebar.others",
        href: "/components",
        icon: ComponentIcon,
        newTab: true
      },
      {
        titleKey: "blocks",
        translationNamespace: "sidebar.others",
        href: "/blocks",
        icon: ComponentIcon,
        newTab: true
      },
      {
        titleKey: "templates",
        translationNamespace: "sidebar.others",
        href: "/templates",
        icon: ProportionsIcon,
        newTab: true
      },
      {
        titleKey: "github",
        translationNamespace: "sidebar.others",
        href: "https://github.com/bundui",
        icon: GithubIcon,
        newTab: true
      }
    ]
  }
];

// Helper to get a translated title from a namespace + key
function useTranslatedTitle(namespace: string, key: string): string {
  const t = useTranslations(namespace);
  return t(key);
}

function TranslatedNavItem({
  item,
  pathname,
  isMobile,
  tCommon
}: {
  item: NavItem[number];
  pathname: string;
  isMobile: boolean;
  tCommon: ReturnType<typeof useTranslations>;
}) {
  const t = useTranslations(item.translationNamespace);
  const title = t(item.titleKey);

  return (
    <SidebarMenuItem>
      {Array.isArray(item.items) && item.items.length > 0 ? (
        <>
          <div className="hidden group-data-[collapsible=icon]:block">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton tooltip={title}>
                  {item.icon && <item.icon />}
                  <span>{title}</span>
                  <ChevronRight className="ms-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                side={isMobile ? "bottom" : "right"}
                align={isMobile ? "end" : "start"}
                className="min-w-48 rounded-lg">
                <DropdownMenuLabel>{title}</DropdownMenuLabel>
                {item.items?.map((subItem) => (
                  <TranslatedDropdownItem key={subItem.titleKey + subItem.href} item={subItem} />
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Collapsible
            className="group/collapsible block group-data-[collapsible=icon]:hidden"
            defaultOpen={!!item.items.find((s) => s.href === pathname)}>
            <CollapsibleTrigger asChild>
              <SidebarMenuButton
                className="hover:text-foreground active:text-foreground hover:bg-[var(--primary)]/10 active:bg-[var(--primary)]/10"
                tooltip={title}>
                {item.icon && <item.icon />}
                <span>{title}</span>
                <ChevronRight className="ms-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
              </SidebarMenuButton>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <SidebarMenuSub>
                {item?.items?.map((subItem, key) => (
                  <TranslatedSubItem key={key} item={subItem} pathname={pathname} />
                ))}
              </SidebarMenuSub>
            </CollapsibleContent>
          </Collapsible>
        </>
      ) : (
        <SidebarMenuButton
          className="hover:text-foreground active:text-foreground hover:bg-[var(--primary)]/10 active:bg-[var(--primary)]/10"
          isActive={pathname === item.href}
          tooltip={title}
          asChild>
          <Link href={item.href as any} target={item.newTab ? "_blank" : ""}>
            {item.icon && <item.icon />}
            <span>{title}</span>
          </Link>
        </SidebarMenuButton>
      )}
      {!!item.isComing && (
        <SidebarMenuBadge className="peer-hover/menu-button:text-foreground opacity-50">
          {tCommon("coming")}
        </SidebarMenuBadge>
      )}
      {!!item.isNew && (
        <SidebarMenuBadge className="border border-green-400 text-green-600 peer-hover/menu-button:text-green-600">
          {tCommon("new")}
        </SidebarMenuBadge>
      )}
      {!!item.isDataBadge && (
        <SidebarMenuBadge className="peer-hover/menu-button:text-foreground">
          {item.isDataBadge}
        </SidebarMenuBadge>
      )}
    </SidebarMenuItem>
  );
}

function TranslatedDropdownItem({ item }: { item: NavItem[number] }) {
  const t = useTranslations(item.translationNamespace);
  const title = t(item.titleKey);

  return (
    <DropdownMenuItem
      className="hover:text-foreground active:text-foreground hover:bg-[var(--primary)]/10! active:bg-[var(--primary)]/10!"
      asChild>
      <a href={item.href}>{title}</a>
    </DropdownMenuItem>
  );
}

function TranslatedSubItem({ item, pathname }: { item: NavItem[number]; pathname: string }) {
  const t = useTranslations(item.translationNamespace);
  const title = t(item.titleKey);

  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton
        className="hover:text-foreground active:text-foreground hover:bg-[var(--primary)]/10 active:bg-[var(--primary)]/10"
        isActive={pathname === item.href}
        asChild>
        <Link href={item.href as any} target={item.newTab ? "_blank" : ""}>
          <span>{title}</span>
        </Link>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
}

export function NavMain() {
  const pathname = usePathname();
  const { isMobile } = useSidebar();
  const tGroups = useTranslations("sidebar.groups");
  const tCommon = useTranslations("common");

  return (
    <>
      {navItemsConfig.map((nav) => (
        <SidebarGroup key={nav.groupKey}>
          <SidebarGroupLabel>{tGroups(nav.groupKey)}</SidebarGroupLabel>
          <SidebarGroupContent className="flex flex-col gap-2">
            <SidebarMenu>
              {nav.items.map((item) => (
                <TranslatedNavItem
                  key={item.titleKey + item.href}
                  item={item}
                  pathname={pathname}
                  isMobile={isMobile}
                  tCommon={tCommon}
                />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ))}
    </>
  );
}

// Re-export for search command compatibility
export const navItems = navItemsConfig;
