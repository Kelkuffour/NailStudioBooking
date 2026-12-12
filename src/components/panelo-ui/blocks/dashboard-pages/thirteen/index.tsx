'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Bell, ChevronLeft, ChevronRight, PanelLeft, Plus } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/panelo-ui/ui/popover'
import { Sheet, SheetContent, SheetTitle } from '@/components/panelo-ui/ui/sheet'
import { useMedia } from '@/components/panelo-ui/hooks/use-media'
import { cn } from '@/components/panelo-ui/lib/utils'
import { BUSINESSES, type Booking } from '@/data'
import { addBooking, getBusiness, useStore } from '@/lib/store'
import { dateLong, minsOf, timeStr } from '@/lib/time'

import { Board, type BoardRow, WeekBoard, type WeekRow } from './board'
import { type Caregiver, clockFull, focusRing, type Status, type Visit } from './data'
import { NewVisitDialog } from './new-visit'
import { Sidebar } from './sidebar'

/* -------------------------------------------------------------------------- */
/*  Rose's schedule (Panelo dashboard-pages/thirteen) on her real bookings.    */
/*  Day and week boards, by team member or by client, filtered by search; a    */
/*  visit opens its card in place, and new bookings check for clashes.         */
/* -------------------------------------------------------------------------- */

/** Warm neutrals from the theme: mixing toward --foreground means dark mode flips itself. */
const theme = {
    '--page': 'color-mix(in oklab, color-mix(in oklab, var(--background) 96%, var(--foreground)) 97.5%, var(--tone-yellow-solid))',
    '--board': 'color-mix(in oklab, color-mix(in oklab, var(--card) 96.5%, var(--foreground)) 98%, var(--tone-yellow-solid))',
    '--rail': 'color-mix(in oklab, var(--card) 98.2%, var(--foreground))',
    '--well': 'color-mix(in oklab, color-mix(in oklab, var(--card) 92.5%, var(--foreground)) 97.5%, var(--tone-yellow-solid))',
    '--line': 'color-mix(in oklab, var(--card) 91.5%, var(--foreground))',
    '--line-strong': 'color-mix(in oklab, var(--card) 84%, var(--foreground))',
} as CSSProperties

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SLUG = BUSINESSES[0].slug
/** Midnight, `offset` days from today, in local time. */
const dayTs = (offset: number) => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() + offset)
    return d.getTime()
}
const dateOf = (offset: number) => {
    const d = new Date(dayTs(offset))
    return { weekday: WEEKDAYS[(d.getDay() + 6) % 7], month: MONTHS[d.getMonth()], date: d.getDate(), index: (d.getDay() + 6) % 7 }
}
const first = (name: string) => {
    const [a, b] = name.trim().split(/\s+/)
    return b ? `${a} ${b[0]}.` : a
}
const nowMinutes = () => minsOf(Date.now())
const STATUS_OF: Record<Exclude<Booking['status'], 'cancelled'>, Status> = { pending: 'at-risk', confirmed: 'confirmed', done: 'completed', noshow: 'missed' }

const segment = 'flex rounded-[10px] bg-(--board) p-[3px] ring-1 ring-(--line)'
const segmentItem = 'h-7 cursor-pointer rounded-[7px] px-2.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-(--line)'
const control = 'flex h-[34px] items-center justify-center gap-1.5 rounded-[10px] bg-card text-[13px] font-medium ring-1 ring-(--line) transition-colors hover:bg-(--board)'

export default function SchedulePage() {
    const [offset, setOffset] = useState(0)
    const [view, setView] = useState<'day' | 'week'>('day')
    const [mode, setMode] = useState<'caregivers' | 'clients'>('caregivers')
    const [query, setQuery] = useState('')
    const [showAll, setShowAll] = useState(false)
    const [selected, setSelected] = useState<string | null>(null)
    const [flash, setFlash] = useState<string | null>(null)
    const [now, setNow] = useState(nowMinutes)
    const [creating, setCreating] = useState(false)
    const [collapsed, setCollapsed] = useState(false)
    const [sheet, setSheet] = useState(false)
    const search = useRef<HTMLInputElement>(null)
    const wide = useMedia('(min-width: 1024px)')

    const store = useStore()
    const biz = getBusiness(SLUG, store) ?? BUSINESSES[0]
    const caregivers: Caregiver[] = biz.staff.map((m, i) => ({ id: m.id, name: m.name, role: i === 0 ? 'Owner' : 'Nail tech' }))
    const live = useMemo(() => store.bookings.filter((b) => b.biz === SLUG && b.status !== 'cancelled'), [store.bookings])

    // The now line moves with the clock.
    useEffect(() => {
        const timer = window.setInterval(() => setNow(nowMinutes()), 30_000)
        return () => window.clearInterval(timer)
    }, [])

    const toVisit = (b: Booking): Visit => {
        const svc = biz.services.find((x) => x.id === b.serviceId)
        const start = minsOf(b.start)
        const end = start + Math.round((b.end - b.start) / 60000)
        let status = STATUS_OF[b.status as keyof typeof STATUS_OF]
        if (status === 'confirmed' && b.start <= Date.now() && Date.now() < b.end) status = 'in-progress'
        return {
            id: b.id,
            caregiver: b.staffId,
            client: first(b.client),
            clientFull: b.client.trim(),
            service: svc?.name ?? 'Nail appointment',
            start,
            end,
            status,
            phone: b.phone && b.phone !== biz.phone ? b.phone : undefined,
            total: b.total ?? svc?.price,
            extras: b.extras || undefined,
            note: b.note || undefined,
        }
    }

    /** The day's visits, straight from the bookings. */
    const dayVisits = useMemo(
        () =>
            (day: number): Visit[] => {
                const from = dayTs(day)
                const to = dayTs(day + 1)
                return live.filter((b) => b.start >= from && b.start < to).map(toVisit)
            },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [live, now]
    )

    const today = dayVisits(offset)
    const q = query.trim().toLowerCase()
    const inScope = (v: Visit) => !q || `${v.clientFull} ${v.phone ?? ''} ${v.service}`.toLowerCase().includes(q)
    const scoped = today.filter(inScope)
    const caregiverOf = (id: string) => caregivers.find((c) => c.id === id)

    const date = dateOf(offset)
    const onShift = new Set(today.map((v) => v.caregiver)).size
    const pending = live.filter((b) => b.status === 'pending' && b.end > Date.now()).sort((a, b) => a.start - b.start)

    // ⌘K / Ctrl+K focuses search, opening the drawer first on small screens.
    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return
            event.preventDefault()
            if (!wide) setSheet(true)
            else setCollapsed(false)
            // Wait a frame so a drawer or a collapsed sidebar is there to receive focus.
            requestAnimationFrame(() => requestAnimationFrame(() => search.current?.focus()))
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [wide])

    useEffect(() => {
        if (!flash) return
        const timer = window.setTimeout(() => setFlash(null), 1800)
        return () => window.clearTimeout(timer)
    }, [flash])

    /* ------------------------------- Day rows ------------------------------ */

    const hoursOf = (list: Visit[]) => list.reduce((sum, v) => sum + (v.end - v.start), 0) / 60
    const dayRows: BoardRow[] =
        mode === 'caregivers'
            ? caregivers.flatMap((c): BoardRow[] => {
                  const mine = scoped.filter((v) => v.caregiver === c.id).sort((a, b) => a.start - b.start)
                  const out = offset === 0 && c.calledOut && !q
                  if (!mine.length && !out) return []
                  return [
                      {
                          key: c.id,
                          title: c.name,
                          avatar: c.avatar,
                          notice: out ? c.calledOut : undefined,
                          subtitle: out ? <span className="text-destructive uppercase">{c.role} · Called out</span> : `${c.role} · ${hoursOf(today.filter((v) => v.caregiver === c.id)).toFixed(1)} h`,
                          visits: mine,
                      },
                  ]
              })
            : Object.values(
                  scoped.reduce<Record<string, Visit[]>>((groups, v) => {
                      ;(groups[v.clientFull] ??= []).push(v)
                      return groups
                  }, {})
              )
                  .sort((a, b) => Math.min(...a.map((v) => v.start)) - Math.min(...b.map((v) => v.start)))
                  .map((list) => ({ key: list[0].clientFull, title: list[0].clientFull, subtitle: list[0].service, visits: list.sort((a, b) => a.start - b.start) }))

    // The called-out row stays last; "Show all" reveals the rest of the shift.
    const ordered = [...dayRows.filter((r) => !r.notice), ...dayRows.filter((r) => r.notice)]
    const PINNED = 11
    const pinned = ordered.filter((r) => !r.notice).slice(0, PINNED - ordered.filter((r) => r.notice).length)
    const rows = showAll || q ? ordered : [...pinned, ...ordered.filter((r) => r.notice)]
    const noun = mode === 'caregivers' ? (ordered.length === 1 ? 'person' : 'people') : ordered.length === 1 ? 'client' : 'clients'

    const count = (st: Status) => today.filter((v) => v.status === st).length
    const waiting = count('at-risk')
    const visitsWord = (n: number) => `${n} ${n === 1 ? 'visit' : 'visits'}`
    const summary = !today.length
        ? { ok: true, title: 'Free day', detail: 'No visits', banner: offset < 0 ? 'Nothing was booked this day' : 'Nothing booked yet · new requests show up here' }
        : waiting
          ? { ok: false, title: `${waiting} to confirm`, detail: `${today.length - waiting} of ${today.length} confirmed`, banner: `${waiting} ${waiting === 1 ? 'request is' : 'requests are'} waiting · open a visit to confirm it or message the client` }
          : offset < 0
            ? { ok: true, title: 'Day closed', detail: visitsWord(today.length), banner: `${count('completed')} done${count('missed') ? ` · ${count('missed')} no-show` : ''}` }
            : { ok: true, title: 'All confirmed', detail: `${today.length} of ${today.length} visits`, banner: `Every visit is confirmed${count('completed') ? ` · ${count('completed')} done so far` : ''}` }

    /* ------------------------------- Week rows ----------------------------- */

    const weekStart = offset - date.index
    const weekDays = Array.from({ length: 7 }, (_, i) => {
        const d = dateOf(weekStart + i)
        return { offset: weekStart + i, label: `${d.weekday.slice(0, 3)} ${d.date}` }
    })
    const weekRows: WeekRow[] = useMemo(() => {
        const perDay = weekDays.map((d) => dayVisits(d.offset).filter(inScope))
        const keys = mode === 'caregivers' ? caregivers.map((c) => c.id) : [...new Set(perDay.flat().map((v) => v.clientFull))]
        return keys
            .map((key): WeekRow => {
                const c = caregiverOf(key)
                const days = perDay.map((list) => {
                    const mine = list.filter((v) => (mode === 'caregivers' ? v.caregiver === key : v.clientFull === key))
                    return { hours: hoursOf(mine), visits: mine.length }
                })
                const total = days.reduce((s, d) => s + d.hours, 0)
                return { key, title: c?.name ?? key, avatar: c?.avatar, subtitle: `${c ? `${c.role} · ` : ''}${total.toFixed(1)} h this week`, days }
            })
            .filter((r) => r.days.some((d) => d.visits))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, weekStart, q, dayVisits])

    const weekTotals = useMemo(() => {
        const list = weekDays.flatMap((d) => dayVisits(d.offset))
        return { visits: list.length, caregivers: new Set(list.map((v) => v.caregiver)).size }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [weekStart, dayVisits])

    const step = (direction: number) => {
        setSelected(null)
        setOffset((o) => o + direction * (view === 'week' ? 7 : 1))
    }

    const sidebar = (
        <Sidebar
            query={query}
            onQuery={setQuery}
            searchRef={search}
            pending={pending.length}
        />
    )

    return (
        <div style={theme} className="flex h-svh min-h-[640px] bg-(--page) p-2 text-foreground sm:p-3 [--board-cols:168px_minmax(0,1fr)] md:[--board-cols:208px_minmax(0,1fr)]">
            {/* Docked sidebar: collapses to nothing on desktop; below lg it lives in a drawer. */}
            <aside inert={collapsed || undefined} className={cn('hidden shrink-0 overflow-hidden transition-[width] duration-300 ease-out lg:block', collapsed ? 'w-0' : 'w-[238px]')}>
                <div className="h-full w-[238px] py-1 ps-2 pe-3.5">{sidebar}</div>
            </aside>
            {!wide ? (
                <Sheet side="left" open={sheet} onOpenChange={setSheet}>
                    <SheetContent className="w-[280px] bg-(--page) p-3" style={theme}>
                        <SheetTitle className="sr-only">Navigation</SheetTitle>
                        {sidebar}
                    </SheetContent>
                </Sheet>
            ) : null}

            <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[14px] bg-card shadow-xs ring-1 ring-(--line)">
                <div className="flex h-[54px] shrink-0 items-center gap-3 border-b border-(--line) ps-3.5 pe-3">
                    <button
                        type="button"
                        aria-label={wide ? (collapsed ? 'Show sidebar' : 'Hide sidebar') : 'Open navigation'}
                        aria-expanded={wide ? !collapsed : sheet}
                        onClick={() => (wide ? setCollapsed((v) => !v) : setSheet(true))}
                        className={cn('grid size-7 place-items-center rounded-[7px] text-muted-foreground hover:bg-(--board) hover:text-foreground', focusRing)}>
                        <PanelLeft className="size-4" aria-hidden />
                    </button>
                    <span aria-hidden className="h-4 w-px bg-(--line)" />
                    <nav aria-label="Breadcrumb" className="min-w-0">
                        <ol className="flex items-center gap-2 text-[13.5px]">
                            <li className="hidden text-muted-foreground sm:block">
                                <a href="#dashboard" className="rounded-sm hover:text-foreground">
                                    Bookings
                                </a>
                            </li>
                            <li aria-hidden className="hidden text-muted-foreground/60 sm:block">
                                <ChevronRight className="size-3.5" />
                            </li>
                            <li aria-current="page" className="font-medium">
                                Schedule
                            </li>
                        </ol>
                    </nav>
                    <div className="ms-auto flex items-center gap-2">
                        <span className="hidden h-[30px] items-center gap-2 rounded-full bg-(--board) px-3 font-mono text-[10.5px] tracking-[0.06em] text-muted-foreground uppercase ring-1 ring-(--line) sm:flex">
                            <span aria-hidden className="relative size-1.5 rounded-full bg-tone-green-solid">
                                <span className="absolute inset-0 animate-ping rounded-full bg-tone-green-solid/60 motion-reduce:hidden" />
                            </span>
                            {dateOf(0).weekday.slice(0, 3)}, {dateOf(0).month} {dateOf(0).date} · {clockFull(now)}
                        </span>
                        <Popover>
                            <PopoverTrigger aria-label={`Requests, ${pending.length} waiting`} className={cn(control, 'relative size-[34px] cursor-pointer', focusRing)}>
                                <Bell className="size-4" aria-hidden />
                                {pending.length ? <span aria-hidden className="absolute end-[7px] top-[7px] size-[7px] rounded-full bg-destructive ring-2 ring-card" /> : null}
                            </PopoverTrigger>
                            <PopoverContent align="end" sideOffset={8} className="w-80 rounded-[14px] p-1.5">
                                <p className="px-2.5 pt-1.5 pb-2 font-mono text-[10.5px] tracking-[0.06em] text-muted-foreground uppercase">Waiting to confirm · {pending.length}</p>
                                {pending.length ? (
                                    <ul className="flex max-h-[360px] flex-col overflow-y-auto">
                                        {pending.map((b) => (
                                            <li key={b.id}>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setOffset(Math.round((new Date(b.start).setHours(0, 0, 0, 0) - dayTs(0)) / 86_400_000))
                                                        setView('day')
                                                        setShowAll(true)
                                                        setSelected(b.id)
                                                    }}
                                                    className={cn('flex w-full cursor-pointer gap-2.5 rounded-[9px] px-2.5 py-2 text-start hover:bg-(--board)', focusRing)}>
                                                    <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-tone-orange-solid" />
                                                    <span className="min-w-0 flex-1">
                                                        <span className="flex items-baseline justify-between gap-2">
                                                            <span className="truncate text-[13px] font-medium">{b.client}</span>
                                                            <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">{timeStr(b.start)}</span>
                                                        </span>
                                                        <span className="block text-[12.5px] text-muted-foreground">
                                                            {biz.services.find((x) => x.id === b.serviceId)?.name ?? 'Nail appointment'} · {dateLong(b.start)}
                                                        </span>
                                                    </span>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                ) : (
                                    <p className="px-2.5 pb-2.5 text-[12.5px] text-muted-foreground">Nothing waiting. New requests show up here.</p>
                                )}
                            </PopoverContent>
                        </Popover>
                    </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-[22px] pb-6 sm:px-6">
                    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
                        <div className="min-w-0">
                            <h1 className="text-[26px] leading-8 font-medium tracking-[-0.02em]">Schedule</h1>
                            <p className="mt-0.5 text-[13.5px] text-muted-foreground">
                                {view === 'week' ? `Week of ${dateOf(weekStart).month} ${dateOf(weekStart).date} · ${visitsWord(weekTotals.visits)} · ${weekTotals.caregivers} working` : `${date.weekday}, ${date.month} ${date.date} · ${visitsWord(today.length)} · ${onShift} working`}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1.5">
                                <button type="button" aria-label={view === 'week' ? 'Previous week' : 'Previous day'} onClick={() => step(-1)} className={cn(control, 'size-[34px] cursor-pointer', focusRing)}>
                                    <ChevronLeft className="size-4" aria-hidden />
                                </button>
                                <button type="button" aria-disabled={offset === 0} onClick={() => offset !== 0 && (setOffset(0), setSelected(null))} className={cn(control, 'cursor-pointer px-3 aria-disabled:cursor-default', focusRing)}>
                                    Today
                                </button>
                                <button type="button" aria-label={view === 'week' ? 'Next week' : 'Next day'} onClick={() => step(1)} className={cn(control, 'size-[34px] cursor-pointer', focusRing)}>
                                    <ChevronRight className="size-4" aria-hidden />
                                </button>
                            </div>
                            <div role="group" aria-label="Range" className={segment}>
                                {(['day', 'week'] as const).map((v) => (
                                    <button key={v} type="button" aria-pressed={view === v} onClick={() => (setView(v), setSelected(null))} className={cn(segmentItem, focusRing)}>
                                        {v === 'day' ? 'Day' : 'Week'}
                                    </button>
                                ))}
                            </div>
                            <div role="group" aria-label="Group by" className={segment}>
                                {(['caregivers', 'clients'] as const).map((m) => (
                                    <button key={m} type="button" aria-pressed={mode === m} onClick={() => (setMode(m), setSelected(null), setShowAll(false))} className={cn(segmentItem, focusRing)}>
                                        {m === 'caregivers' ? 'Team' : 'Clients'}
                                    </button>
                                ))}
                            </div>
                            <button type="button" onClick={() => setCreating(true)} className={cn('flex h-[34px] cursor-pointer items-center gap-1.5 rounded-[10px] bg-foreground px-3.5 text-[13px] font-medium text-background hover:bg-foreground/90', focusRing)}>
                                <Plus className="size-4" aria-hidden />
                                New visit
                            </button>
                        </div>
                    </div>

                    <div className="mt-[18px]">
                        {view === 'day' ? (
                            <Board
                                title={`${date.weekday.slice(0, 3)}, ${date.month} ${date.date} · by ${mode === 'caregivers' ? 'team' : 'client'}`}
                                columnLabel={mode === 'caregivers' ? 'Team · hours' : 'Client · service'}
                                rows={rows}
                                summary={summary}
                                now={offset === 0 ? now : null}
                                caregiverOf={caregiverOf}
                                labelOf={(v) => (mode === 'caregivers' ? v.client : first(caregiverOf(v.caregiver)?.name ?? ''))}
                                selected={selected}
                                onSelect={setSelected}
                                flash={flash}
                                footer={
                                    rows.length ? (
                                        <span className="flex items-center gap-2">
                                            Showing {rows.length} of {ordered.length} {noun}
                                            {ordered.length > rows.length || showAll ? (
                                                <button type="button" onClick={() => setShowAll((v) => !v)} className={cn('rounded-sm text-foreground uppercase underline-offset-2 hover:underline', focusRing)}>
                                                    · {showAll ? 'Show fewer' : 'Show all'}
                                                </button>
                                            ) : null}
                                        </span>
                                    ) : (
                                        <span>{q ? `No ${noun} match “${query.trim()}”` : 'No visits this day'}</span>
                                    )
                                }
                            />
                        ) : (
                            <WeekBoard
                                title={`Week of ${dateOf(weekStart).month} ${dateOf(weekStart).date} · by ${mode === 'caregivers' ? 'team' : 'client'}`}
                                days={weekDays}
                                today={0}
                                rows={weekRows}
                                onOpenDay={(day) => {
                                    setOffset(day)
                                    setView('day')
                                    setSelected(null)
                                }}
                                footer={<span>{weekRows.length} {mode === 'caregivers' ? (weekRows.length === 1 ? 'person' : 'people') : weekRows.length === 1 ? 'client' : 'clients'} this week</span>}
                            />
                        )}
                    </div>
                </div>
            </main>

            <NewVisitDialog
                open={creating}
                onOpenChange={setCreating}
                caregivers={caregivers}
                services={biz.services}
                dayLabel={`${date.weekday.slice(0, 3)}, ${date.month} ${date.date}`}
                visits={dayVisits(offset)}
                onCreate={(draft) => {
                    const svc = biz.services.find((x) => x.id === draft.serviceId)
                    const digits = draft.phone.replace(/\D/g, '').replace(/^233/, '').replace(/^0/, '')
                    const start = dayTs(offset) + draft.start * 60_000
                    const made = addBooking({
                        biz: SLUG,
                        serviceId: draft.serviceId,
                        staffId: draft.caregiver,
                        start,
                        end: dayTs(offset) + draft.end * 60_000,
                        client: draft.clientFull,
                        phone: digits ? `233${digits}` : biz.phone,
                        status: 'confirmed',
                        source: 'walkin',
                        total: svc?.price,
                    })
                    setView('day')
                    setShowAll(true)
                    setSelected(null)
                    setFlash(made.id)
                }}
            />
        </div>
    )
}
