import { useEffect, useRef, useState } from "react"
import { ArrowLeft, CalendarDays, FileText, Film, Plus, Shapes, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { Live, Space } from "./live"
import { poster, standing, type Project } from "./model"
import { IconButton, Logo, Shot } from "./parts"
import { asksDue, clientAsk, flowsFor, footageAsk, leadOf, ready, takesFiles, type Answers, type Ask, type Flow, type Folder, type Sent } from "./start"

type Act = Pick<Live, "begin" | "upload" | "folders">
const Top = ({ title, space, onBack }: { title: string; space?: Space; onBack: () => void }) => <header className="flex min-h-[72px] shrink-0 items-center gap-3 px-6 max-md:px-4"><IconButton name="Back" onClick={onBack} className="-ml-2"><ArrowLeft /></IconButton>{space && <Logo src={space.logo} name={space.name} />}<h1 className="min-w-0 flex-1 truncate text-xl font-semibold tracking-tight">{title}</h1></header>

/** New project: what can be made here. Each goes by the last thing it made. */
export function Kinds({ space, flows, projects, onPick, onBack }: { space?: Space; flows: Flow[]; projects: Project[]; onPick: (id: string) => void; onBack: () => void }) {
  const l = flowsFor(flows, space?.id), face = (f: Flow) => { const p = projects.filter(p => p.flow === f.id && (!space || p.space === space.id)).sort((a, b) => +(standing(b).status === "approved") - +(standing(a).status === "approved") || b.at - a.at).find(p => poster(p)); return p && poster(p) }
  return <><Top title="New project" space={space} onBack={onBack} />
    <div className="quiet min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-10 max-md:px-4">{l.length ? <ul className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-4 gap-y-6 md:grid-cols-[repeat(auto-fill,minmax(208px,1fr))]">{l.map(f => { const c = face(f)
      return <li key={f.id}><button type="button" data-kind={f.id} onClick={() => onPick(f.id)} className="group block w-full rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring">
        <span className="relative block aspect-[4/3] overflow-hidden rounded-2xl bg-muted">{c ? <Shot cut={c} className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" /> : <Shapes className="absolute inset-0 m-auto size-8 text-muted-foreground" />}</span><b className="mt-2.5 block text-base leading-6 font-semibold">{f.name}</b></button></li> })}</ul>
      : <p className="grid h-full place-items-center pb-24 text-center text-muted-foreground">There is no workflow to start here yet.</p>}</div></>
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
function Day({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false), day = value ? new Date(value + "T12:00") : undefined
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button id={id} type="button" variant="outline" className={cn("h-12 w-48! justify-start text-base font-normal", !day && "text-muted-foreground")}><CalendarDays />{day ? day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "Pick a day"}</Button></PopoverTrigger><PopoverContent align="start" className="w-auto p-0"><Calendar mode="single" selected={day} defaultMonth={day} disabled={{ before: new Date() }} onSelect={d => { onChange(d ? iso(d) : ""); setOpen(false) }} /></PopoverContent></Popover>
}
/* a size is drawn, so it needs no reading */
const drawn = (o: string) => { const [w, h] = o.split(":").map(Number); return w && h ? <span className="grid size-6 shrink-0 place-items-center"><span className="rounded-[3px] border-2 border-current" style={w > h ? { width: 22, aspectRatio: w / h } : { height: 22, aspectRatio: w / h }} /></span> : undefined }

type Up = { id: number; name: string; url?: string; bad?: string }
/** Files for one question. Each goes up as soon as it's added, so Start never waits on them unseen. */
function Files({ id, label, list, onAdd, onDrop }: { id: string; label: string; list: Up[]; onAdd: (l: File[]) => void; onDrop: (id: number) => void }) {
  const box = useRef<HTMLInputElement>(null)
  return <div className="flex w-full flex-wrap items-center gap-2"><Button type="button" variant="ghost" className="-ml-3 w-auto! px-3 text-muted-foreground" onClick={() => box.current!.click()}><Plus />Add files</Button><input ref={box} id={id} type="file" multiple tabIndex={-1} aria-label={`Files for ${label}`} className="sr-only" onChange={e => { onAdd([...e.target.files!]); e.target.value = "" }} />
    {list.map(f => <span key={f.id} title={f.bad ?? f.name} aria-busy={!f.url && !f.bad} className={cn("flex h-10 max-w-64 items-center gap-2 rounded-lg bg-muted pr-1 pl-3 text-sm", !f.url && !f.bad && "starting", f.bad && "text-(--bad-ink)")}><FileText className="size-4 shrink-0" /><span className="min-w-0 truncate">{f.bad ? `${f.name} didn’t upload` : f.name}</span><Button type="button" size="icon-sm" variant="ghost" aria-label={`Remove ${f.name}`} onClick={() => onDrop(f.id)}><X /></Button></span>)}</div>
}

export function Answer({ ask, value, onChange }: { ask: Ask; value: string; onChange: (v: string) => void }) {
  const id = "ask-" + ask.key, o = ask.options ?? []
  if (ask.type === "choice" && o.length > 6) return <Select value={value} onValueChange={onChange}><SelectTrigger id={id} className="h-12! w-full text-base"><SelectValue placeholder="Pick one" /></SelectTrigger><SelectContent>{o.map(x => <SelectItem key={x} value={x}>{ask.logos?.[x] && <Logo src={ask.logos[x]} name={x} className="size-5" />}{x}</SelectItem>)}</SelectContent></Select>
  if (ask.type === "choice") return <RadioGroup aria-label={ask.label} value={value} onValueChange={onChange} className="grid-cols-[repeat(auto-fit,minmax(140px,1fr))]">{o.map(x => <FieldLabel key={x} htmlFor={`${id}-${x}`} className="cursor-pointer bg-background"><Field orientation="horizontal" className="items-center! *:data-[slot=radio-group-item]:mt-0!"><FieldContent className="flex-row items-center gap-2.5">{ask.logos?.[x] ? <Logo src={ask.logos[x]} name={x} className="size-6" /> : drawn(x)}<FieldTitle>{x}</FieldTitle></FieldContent><RadioGroupItem value={x} id={`${id}-${x}`} /></Field></FieldLabel>)}</RadioGroup>
  if (ask.type === "date") return <Day id={id} value={value} onChange={onChange} />
  if (ask.type === "long" || ask.type === "document") return <Textarea id={id} value={value} onChange={e => onChange(e.target.value)} className="min-h-24 text-base!" />
  return <Input id={id} type={ask.type === "email" ? "email" : "text"} value={value} placeholder={ask.type === "file" ? "Or paste a link" : undefined} onChange={e => onChange(e.target.value)} className="h-12 text-base!" />
}

const NOBODY = "~"
/** One workflow's form. Its brief is the big question; what can be left out waits behind one line. */
export function Form({ flow, space, spaces, given, act, onStarted, onBack }: { flow: Flow; /** files picked in Assets */ given?: Folder[]; space?: Space; spaces: Space[]; act: Act; onStarted: (id: string) => void; onBack: () => void }) {
  const own = space ?? spaces.find(s => s.id === flow.client), [to, setTo] = useState(own?.id ?? (spaces.length ? "" : NOBODY)), client = to === NOBODY ? "" : to
  const [said, setSaid] = useState<Record<string, string>>(() => Object.fromEntries(flow.asks.filter(a => a.preset).map(a => [a.key, a.preset!]))), [ups, setUps] = useState<Record<string, Up[]>>({}), [folders, setFolders] = useState<Folder[]>([]), [from, setFrom] = useState(""), [taken, setTaken] = useState(given ?? []), [due, setDue] = useState(""), [more, setMore] = useState(false), [busy, setBusy] = useState(false), [why, setWhy] = useState(""), next = useRef(0)
  useEffect(() => { setFrom(""); setFolders([]); if (!to) return; let live = true; act.folders(client, flow.id).then(l => live && setFolders(l), () => { }); return () => { live = false } }, [to, flow.id])
  const set = (k: string) => (v: string) => setSaid(s => ({ ...s, [k]: v })), change = (k: string, f: (l: Up[]) => Up[]) => setUps(u => ({ ...u, [k]: f(u[k] ?? []) }))
  const add = (k: string) => (l: File[]) => { for (const file of l) { const id = next.current++; change(k, x => [...x, { id, name: file.name }]); act.upload(file).then(url => change(k, x => x.map(f => f.id === id ? { ...f, url, ...(!url && { bad: f.name }) } : f)), e => change(k, x => x.map(f => f.id === id ? { ...f, bad: e.message } : f))) } }
  const files = Object.fromEntries(Object.entries(ups).map(([k, l]) => [k, l.flatMap((f): Sent[] => f.url ? [{ name: f.name, url: f.url }] : [])])), all = Object.values(ups).flat(), going = all.some(f => !f.url && !f.bad), failed = all.some(f => f.bad)
  const name = spaces.find(s => s.id === client)?.name, whose = clientAsk(flow, name), told = whose ? { [whose.key]: name!, ...said } : said
  const x: Answers = { said: told, files, footage: taken.length ? taken : from !== "" && folders[Number(from)] ? [folders[Number(from)]] : undefined, ...(due && { due: new Date(due + "T17:00").getTime() }) }
  const lead = leadOf(flow), shoot = footageAsk(flow), rest = flow.asks.filter(a => a !== lead && !(a === whose && a.type === "choice")), first = rest.filter(a => a.required || takesFiles(a) || a.type === "date"), later = rest.filter(a => !first.includes(a)), can = !!to && ready(flow, x) && !going && !failed && !busy
  const Uploads = (a: Ask) => <Files id={`file-${a.key}`} label={a.label} list={ups[a.key] ?? []} onAdd={add(a.key)} onDrop={id => change(a.key, l => l.filter(f => f.id !== id))} />
  const go = async () => { setBusy(true); setWhy(""); try { onStarted(await act.begin(flow, client, x)) } catch (e) { setWhy(e instanceof Error ? e.message : String(e)); setBusy(false) } }
  const Folders = ({ id }: { id: string }) => taken.length ? <span className="flex h-12 w-full items-center gap-2 rounded-lg bg-muted pr-1 pl-3"><Film className="size-4 shrink-0" /><span className="min-w-0 flex-1 truncate">{taken[0].name}</span><Button id={id} type="button" size="icon-sm" variant="ghost" aria-label="Use other footage" onClick={() => setTaken([])}><X /></Button></span> : <Select value={from} onValueChange={setFrom}><SelectTrigger id={id} aria-label="Footage folder" className="h-12! w-full text-base"><SelectValue placeholder="Pick a folder" /></SelectTrigger><SelectContent>{folders.map((f, i) => <SelectItem key={i} value={String(i)}>{f.name}<span className="text-muted-foreground tabular-nums">{f.files} {f.files === 1 ? "file" : "files"}</span></SelectItem>)}</SelectContent></Select>
  const row = (a: Ask) => { const name = <>{a.label}{a.required && <span className="font-normal text-muted-foreground">Needed</span>}</>
    return <Field key={a.key}>{a.type === "choice" && (a.options?.length ?? 0) <= 6 ? <FieldTitle>{name}</FieldTitle> : <FieldLabel htmlFor={"ask-" + a.key}>{name}</FieldLabel>}{a.hint && <FieldDescription>{a.hint}</FieldDescription>}{a === shoot && (folders.length > 0 || taken.length > 0) && Folders({ id: "footage" })}<Answer ask={a} value={told[a.key] ?? ""} onChange={set(a.key)} />{takesFiles(a) && Uploads(a)}</Field> }
  return <><Top title={flow.name} space={own} onBack={onBack} />
    <div className="quiet min-h-0 flex-1 overflow-y-auto px-6 max-md:px-4"><form className="mx-auto flex min-h-full max-w-2xl flex-col gap-8 pt-2" onSubmit={e => { e.preventDefault(); if (can) void go() }}>
      {!own && spaces.length > 0 && <Select value={to} onValueChange={setTo}><SelectTrigger aria-label="Client" className="h-12! w-full text-base"><SelectValue placeholder="Which client?" /></SelectTrigger><SelectContent>{spaces.map(s => <SelectItem key={s.id} value={s.id}><Logo src={s.logo} name={s.name} className="size-5" />{s.name}</SelectItem>)}<SelectItem value={NOBODY}>No client</SelectItem></SelectContent></Select>}
      <FieldGroup className="gap-7">
        {lead && <Field><FieldLabel htmlFor="lead" className="text-2xl font-semibold tracking-tight">{lead.label}</FieldLabel>{lead.hint && <FieldDescription>{lead.hint}</FieldDescription>}<Textarea id="lead" autoFocus value={told[lead.key] ?? ""} onChange={e => set(lead.key)(e.target.value)} className="min-h-36 p-3.5 text-base!" />{Uploads(lead)}</Field>}
        {!shoot && (folders.length > 0 || taken.length > 0) && <Field><FieldLabel htmlFor="footage">Footage</FieldLabel>{Folders({ id: "footage" })}</Field>}
        {first.map(row)}
        {!asksDue(flow) && <Field><FieldLabel htmlFor="due">Due</FieldLabel><Day id="due" value={due} onChange={setDue} /></Field>}
        {more && later.map(row)}
        {!more && later.length > 0 && <button type="button" onClick={() => setMore(true)} className="flex w-full items-center gap-3 rounded-2xl bg-muted p-4 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"><span className="min-w-0 flex-1"><b className="block font-medium">Everything else</b><span className="block truncate text-muted-foreground">{later.map(a => told[a.key] || a.label).join(", ")}</span></span><Plus className="size-5 shrink-0" /></button>}
      </FieldGroup>
      <div className="sticky bottom-0 mt-auto flex items-center justify-end gap-4 bg-background pt-3 pb-5">{why && <p role="alert" className="min-w-0 flex-1 text-(--bad-ink)">{why}</p>}<Button type="submit" disabled={!can} className="min-w-32">{busy ? "Starting" : going ? "Uploading" : "Start project"}</Button></div>
    </form></div></>
}
