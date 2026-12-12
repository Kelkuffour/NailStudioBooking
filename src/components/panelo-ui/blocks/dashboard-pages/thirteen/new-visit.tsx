'use client'

import { useId, useState } from 'react'

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/panelo-ui/ui/dialog'
import { Input } from '@/components/panelo-ui/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/panelo-ui/ui/select'
import { cn } from '@/components/panelo-ui/lib/utils'

import { type Caregiver, clock, clockFull, DAY_END, DAY_START, focusRing, type Visit } from './data'

const STARTS = Array.from({ length: (DAY_END - DAY_START) / 30 }, (_, i) => DAY_START + i * 30)

export type NewVisit = { caregiver: string; clientFull: string; phone: string; serviceId: string; start: number; end: number }

type NewVisitProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    caregivers: Caregiver[]
    services: { id: string; name: string; mins: number; price: number }[]
    /** The day the visit goes on, e.g. "Sat, Dec 12". */
    dayLabel: string
    visits: Visit[]
    onCreate: (visit: NewVisit) => void
}

export function NewVisitDialog({ open, onOpenChange, caregivers, services, dayLabel, visits, onCreate }: NewVisitProps) {
    const id = useId()
    const [client, setClient] = useState('')
    const [phone, setPhone] = useState('')
    const [service, setService] = useState(services[0]?.id ?? '')
    const [caregiver, setCaregiver] = useState(caregivers[0]?.id ?? '')
    const [start, setStart] = useState(String(15 * 60))
    const [tried, setTried] = useState(false)

    const from = Number(start)
    const svc = services.find((x) => x.id === service)
    const to = from + (svc?.mins ?? 60)
    const name = client.trim()
    // The visit can't sit on top of one the caregiver already has.
    const clash = visits.find((v) => v.caregiver === caregiver && v.start < to && from < v.end)
    const error = !name ? 'Enter the client’s name.' : to > DAY_END ? `Ends after ${clockFull(DAY_END)}. Pick an earlier time.` : clash ? `Overlaps ${clash.client} (${clock(clash.start)} – ${clock(clash.end)}). Pick another time.` : ''

    const reset = () => {
        setClient('')
        setPhone('')
        setTried(false)
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => {
                onOpenChange(next)
                if (!next) reset()
            }}>
            <DialogContent className="sm:max-w-[440px]">
                <DialogHeader>
                    <DialogTitle>New visit</DialogTitle>
                    <DialogDescription>Adds a confirmed booking on {dayLabel}.</DialogDescription>
                </DialogHeader>

                <form
                    id={`${id}-form`}
                    noValidate
                    className="grid gap-4"
                    onSubmit={(e) => {
                        e.preventDefault()
                        setTried(true)
                        if (error) return
                        onCreate({ caregiver, clientFull: name, phone: phone.trim(), serviceId: service, start: from, end: to })
                        onOpenChange(false)
                        reset()
                    }}>
                    <Field label="Client" htmlFor={`${id}-client`}>
                        <Input id={`${id}-client`} autoFocus placeholder="eg. Akosua Mensah" value={client} onValueChange={setClient} aria-invalid={tried && !name ? true : undefined} />
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                        <Field label="Service">
                            <Select value={service} onValueChange={(v) => v && setService(String(v))}>
                                <SelectTrigger aria-label="Service" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {services.map((x) => (
                                        <SelectItem key={x.id} value={x.id}>
                                            {x.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label="With">
                            <Select value={caregiver} onValueChange={(v) => v && setCaregiver(String(v))}>
                                <SelectTrigger aria-label="With" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {caregivers.map((c) => (
                                        <SelectItem key={c.id} value={c.id}>
                                            {c.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label="Starts">
                            <Select value={start} onValueChange={(v) => v && setStart(String(v))}>
                                <SelectTrigger aria-label="Start time" className="w-full">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {STARTS.map((m) => (
                                        <SelectItem key={m} value={String(m)}>
                                            {clockFull(m)}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </Field>
                        <Field label="WhatsApp number" htmlFor={`${id}-phone`}>
                            <Input id={`${id}-phone`} type="tel" inputMode="tel" placeholder="eg. 024 123 4567" value={phone} onValueChange={setPhone} />
                        </Field>
                    </div>
                    <p className={cn('text-[12.5px]', tried && error ? 'text-destructive' : 'text-muted-foreground')} role={tried && error ? 'alert' : undefined}>
                        {tried && error ? error : `${clockFull(from)} to ${clockFull(to)}${svc ? ` · GH₵${svc.price}` : ''}${clash ? ' · overlaps an existing visit' : ''}`}
                    </p>
                </form>

                <DialogFooter>
                    <DialogClose className={cn('h-9 rounded-[9px] px-3.5 text-[13px] font-medium ring-1 ring-(--line) hover:bg-(--board)', focusRing)}>Cancel</DialogClose>
                    <button type="submit" form={`${id}-form`} className={cn('h-9 rounded-[9px] bg-foreground px-3.5 text-[13px] font-medium text-background hover:bg-foreground/90', focusRing)}>
                        Add booking
                    </button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
    return (
        <div className="grid gap-1.5">
            {htmlFor ? (
                <label htmlFor={htmlFor} className="text-[12.5px] font-medium">
                    {label}
                </label>
            ) : (
                <span className="text-[12.5px] font-medium">{label}</span>
            )}
            {children}
        </div>
    )
}
