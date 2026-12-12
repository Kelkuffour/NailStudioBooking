import { Bell, CalendarDays, House, LayoutGrid, type LucideIcon } from 'lucide-react'

/* -------------------------------------------------------------------------- */
/*  Shared types and formats for the schedule board. Visits come from Rose's   */
/*  real bookings (see index.tsx). Times are minutes from midnight.            */
/* -------------------------------------------------------------------------- */

export const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background'

export const org = { name: 'Nails Voyage', agency: 'Mobile nail service' }
export const user = { name: 'Rose', role: 'Owner' }

/** The timeline runs 8 AM → 8 PM, Rose's longest working day. */
export const DAY_START = 8 * 60
export const DAY_END = 20 * 60

export type NavItem = { label: string; icon: LucideIcon; href: string; active?: boolean; badge?: number }
export const navFor = (pending: number): { label: string; items: NavItem[] }[] => [
    {
        label: 'Bookings',
        items: [
            { label: 'Dashboard', icon: LayoutGrid, href: '#dashboard' },
            { label: 'Schedule', icon: CalendarDays, href: '#schedule', active: true },
            { label: 'Requests', icon: Bell, href: '#dashboard', badge: pending || undefined },
        ],
    },
    {
        label: 'Clients',
        items: [{ label: 'Booking page', icon: House, href: '#' }],
    },
]

export type Status = 'confirmed' | 'in-progress' | 'completed' | 'missed' | 'at-risk'

export const STATUS: Record<Status, { label: string }> = {
    confirmed: { label: 'Confirmed' },
    'in-progress': { label: 'In progress' },
    completed: { label: 'Done' },
    missed: { label: 'No-show' },
    'at-risk': { label: 'Waiting to confirm' },
}

export type Caregiver = { id: string; name: string; role: string; avatar?: string; calledOut?: string }

export type Visit = {
    id: string
    caregiver: string
    client: string
    /** The full name the visit card shows. */
    clientFull: string
    service: string
    start: number
    end: number
    status: Status
    phone?: string
    total?: number
    extras?: string
    note?: string
}

/* --------------------------------- Formats --------------------------------- */

/** "7:30", "12:30" — the board's compact clock, no meridiem. */
export const clock = (minutes: number) => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')}`
/** "10:00 AM". */
export const clockFull = (minutes: number) => `${clock(minutes)} ${minutes < 12 * 60 ? 'AM' : 'PM'}`
/** "7 AM". */
export const hourLabel = (hour: number) => `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
export const initials = (name: string) =>
    name
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
