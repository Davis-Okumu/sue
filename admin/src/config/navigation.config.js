import {
    LayoutDashboard,
    BookOpen,
    Tags,
    Package,
    ShoppingBag,
    CreditCard,
    Users,
    HeartHandshake,
    ClipboardList,
    FileText,
    TicketPercent,
    Headphones,
    Mail,
    Settings,
    UserRound,
} from 'lucide-react'

export const NAVIGATION_GROUPS = Object.freeze([
    {
        id: 'overview',
        label: 'Overview',
        items: [
            {
                id: 'dashboard',
                label: 'Dashboard',
                path: '/',
                icon: LayoutDashboard,
                end: true,
            },
        ],
    },
    {
        id: 'commerce',
        label: 'Commerce',
        items: [
            {
                id: 'books',
                label: 'Books',
                path: '/books',
                icon: BookOpen,
            },
            {
                id: 'categories',
                label: 'Categories',
                path: '/categories',
                icon: Tags,
            },
            {
                id: 'inventory',
                label: 'Inventory',
                path: '/inventory',
                icon: Package,
            },
            {
                id: 'orders',
                label: 'Orders',
                path: '/orders',
                icon: ShoppingBag,
            },
            {
                id: 'payments',
                label: 'Payments & Refunds',
                path: '/payments',
                icon: CreditCard,
            },
            {
                id: 'customers',
                label: 'Customers',
                path: '/customers',
                icon: Users,
            },
        ],
    },
    {
        id: 'programs',
        label: 'Mental Health',
        items: [
            {
                id: 'programs',
                label: 'Programs',
                path: '/programs',
                icon: HeartHandshake,
            },
            {
                id: 'registrations',
                label: 'Program Registrations',
                path: '/program-registrations',
                icon: ClipboardList,
            },
        ],
    },
    {
        id: 'engagement',
        label: 'Content & Engagement',
        items: [
            {
                id: 'blog',
                label: 'Blog',
                path: '/blog',
                icon: FileText,
            },
            {
                id: 'coupons',
                label: 'Coupons',
                path: '/coupons',
                icon: TicketPercent,
            },
            {
                id: 'support',
                label: 'Support',
                path: '/support',
                icon: Headphones,
            },
            {
                id: 'newsletter',
                label: 'Newsletter',
                path: '/newsletter',
                icon: Mail,
            },
        ],
    },
    {
        id: 'administration',
        label: 'Administration',
        items: [
            {
                id: 'settings',
                label: 'Settings',
                path: '/settings',
                icon: Settings,
            },
            {
                id: 'account',
                label: 'My Account',
                path: '/account',
                icon: UserRound,
            },
        ],
    },
])

export const NAVIGATION_ITEMS = Object.freeze(
    NAVIGATION_GROUPS.flatMap((group) => group.items),
)

export function getNavigationItem(pathname) {
    if (typeof pathname !== 'string') {
        return null
    }

    return NAVIGATION_ITEMS.find((item) => {
        if (item.end) {
            return pathname === item.path
        }

        return (
            pathname === item.path ||
            pathname.startsWith(`${item.path}/`)
        )
    }) ?? null
}

export function getPageTitle(pathname) {
    return getNavigationItem(pathname)?.label || 'Administration'
}
