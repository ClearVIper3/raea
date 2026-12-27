import { useState } from "react"
import { ArrowUpRight, Check, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import type { Project } from "./model"
import { Answer } from "./new"
import type { Ask } from "./start"
import { sayable, type Reply, type Thing, type Wait } from "./wait"

const OTHER = "Something else"
/** One question. A list that may not have the answer lets you write it. */
export function Asked({ ask, value, onChange }: { ask: Ask; value: string; onChange: (v: string) => void }) {
  const [own, setOwn] = useState(false), pick = ask.type === "choice" && ask.open
  const name = <>{ask.label}{ask.required && <span className="font-normal text-muted-foreground">Needed</span>}</>
  return <Field>{ask.type === "choice" ? <FieldTitle>{name}</FieldTitle> : <FieldLabel htmlFor={"ask-" + ask.key}>{name}</FieldLabel>}{ask.hint && <FieldDescription>{ask.hint}</FieldDescription>}
    <Answer ask={pick ? { ...ask, options: [...ask.options!, OTHER] } : ask} value={own ? OTHER : value} onChange={v => { const o = !!pick && v === OTHER; setOwn(o); onChange(o ? "" : v) }} />{own && <Input autoFocus aria-label={ask.label} value={value} onChange={e => onChange(e.target.value)} className="h-9 text-base!" />}</Field>
}
/** The address a yes is given with, kept in this browser. */
const KEPT = "raea.review.email"
export const mail = { get: () => localStorage.getItem(KEPT) ?? "", keep: (v: string) => localStorage.setItem(KEPT, v) }
export const Mail = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <Field><FieldLabel htmlFor="mail">Your email, to go with your approval</FieldLabel><Input id="mail" type="email" autoComplete="email" value={value} onChange={e => onChange(e.target.value)} className="h-9 text-base!" /></Field>

/** What agents write, as they mean it: headings, lists and bold. Anything else is its own words. */
export function Words({ children, className }: { children: string; className?: string }) {
  const bold = (t: string) => t.split(/\*\*(.+?)\*\*/).map((x, i) => i % 2 ? <b key={i} className="font-semibold">{x}</b> : x)
  return <div className={cn("flex flex-col gap-2 text-lg leading-6 text-pretty break-words", className)}>{children.trim().split(/\n+/).map((l, i) => { const h = /^#{1,6}\s+(.*)/.exec(l), li = /^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/.exec(l); return h ? <b key={i} className="mt-3 text-lg font-semibold first:mt-0">{h[1]}</b> : li ? <p key={i} className="flex gap-2.5"><span aria-hidden={!li[1]} className="min-w-3 shrink-0 text-muted-foreground tabular-nums">{li[1] ? `${li[1]}.` : "•"}</span><span className="min-w-0">{bold(li[2])}</span></p> : <p key={i}>{bold(l)}</p> })}</div>
}
export const Things = ({ l }: { l: Thing[] }) => l.length > 0 && <ul className="flex flex-col gap-2">{l.map(f => <li key={f.url}><a href={f.url} target="_blank" rel="noreferrer" className="flex h-11 items-center gap-2.5 rounded-xl bg-muted px-3 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"><FileText className="size-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1 truncate font-medium">{f.name}</span><ArrowUpRight className="size-4 shrink-0 text-muted-foreground" /></a></li>)}</ul>

type Props = { p: Project; wait: Wait; onReply: (r: Reply) => Promise<boolean>; onStart?: () => void; onDone?: () => void }
/** The one thing a project needs from you when it isn't a mark on a video. */
export function Decide({ p, wait, onReply, onStart, onDone }: Props) {
  const [said, setSaid] = useState<Record<string, string>>(() => Object.fromEntries(wait.asks.filter(a => a.preset).map(a => [a.key, a.preset!]))), [note, setNote] = useState(""), [no, setNo] = useState(false), [pick, setPick] = useState<number>(), [email, setEmail] = useState(mail.get), [busy, setBusy] = useState(false)
  const reply = (yes: boolean): Reply => ({ yes, note, ...(wait.asks.length && { said }), ...(pick !== undefined && { pick }), ...(yes && wait.email && { email }) })
  const go = async (yes: boolean) => { setBusy(true); if (yes && wait.email) mail.keep(email); const ok = await onReply(reply(yes)); setBusy(false); if (ok) onDone?.() }
  const yes = (name: string, on = true) => <Button key="yes" disabled={busy || !sayable(wait, reply(on))} onClick={() => void go(on)} className="min-w-28">{busy ? "Sending" : name}</Button>
  const more = p.maker ?? "raea"
  return <div className="flex flex-col gap-5">
    {wait.does === "missing" && (wait.open ? <div className="flex flex-col gap-2 text-lg leading-6"><p>{wait.open.length > 1 ? "These still need an answer:" : "This still needs an answer:"}</p><ul className="flex flex-col gap-1">{wait.open.map(q => <li key={q} className="font-medium">{q}</li>)}</ul></div> : <p className="text-lg leading-6">The brief leaves something out.{wait.url ? " Add it, or start with what is there." : ""}</p>)}
    {wait.fewer && <p className="text-lg leading-6">There is enough for {wait.fewer.count} of the {wait.fewer.asks} videos you asked for.</p>}
    {!no && wait.asks.map(a => <Asked key={a.key} ask={a} value={said[a.key] ?? ""} onChange={v => setSaid(s => ({ ...s, [a.key]: v }))} />)}
    {wait.picks && <div role="radiogroup" aria-label="Pick one" className="flex flex-col gap-2">{wait.picks.map((x, i) => <button key={i} type="button" role="radio" aria-checked={pick === i} onClick={() => setPick(i)} className={cn("flex min-h-11 items-center gap-2.5 rounded-xl bg-muted px-3 py-3 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50", pick === i && "ring-2 ring-foreground")}><span className="min-w-0 flex-1 font-medium">{x.name}</span>{x.best && <span className="text-sm text-muted-foreground">{more}’s pick</span>}{pick === i && <Check className="size-4" />}</button>)}</div>}
    {no && <Field><FieldLabel htmlFor="why">What should change?</FieldLabel><Textarea id="why" autoFocus value={note} onChange={e => setNote(e.target.value)} className="min-h-28 rounded-lg text-base!" /></Field>}
    {!no && wait.email && wait.does === "approve" && <Mail value={email} onChange={setEmail} />}
    <div className="flex flex-wrap justify-end gap-2">{wait.does === "missing" ? <><Button variant={wait.url ? "secondary" : "default"} disabled={busy} onClick={onStart}>Start with this</Button>{wait.url && <Button asChild><a href={wait.url} target="_blank" rel="noreferrer">Add what’s missing</a></Button>}</>
      : wait.does === "seen" ? yes("Got it") : wait.does === "choose" ? yes("Choose this one") : wait.does === "answer" ? yes("Send answer")
      : wait.fewer ? <><Button variant="secondary" disabled={busy} onClick={() => void go(false)}>Keep all {wait.fewer.asks}</Button>{yes(`Make ${wait.fewer.count}`)}</>
      : no ? <><Button variant="ghost" onClick={() => setNo(false)}>Back</Button>{yes("Send", false)}</> : <><Button variant="secondary" onClick={() => setNo(true)}>Needs changes</Button>{yes("Approve")}</>}</div>
  </div>
}
const ASKS = { approve: ["Approve", "Is this ready?"], seen: ["Got it", ""], choose: ["Choose", "Which one?"], answer: ["Answer", "A question about the brief"], fewer: ["Answer", "Fewer videos than you asked for"], missing: ["Add what’s missing", "Something is missing"] } as const
/** The same, from the header of a project that has videos to watch. */
export function DecideButton(x: Props & { told?: string }) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [name, title] = ASKS[x.wait.does]
  if (x.wait.does === "seen") return <Button disabled={busy} onClick={async () => { setBusy(true); await x.onReply({ yes: true }); setBusy(false) }}><Check />{name}</Button>
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button>{x.wait.done ? "Sign off" : name}</Button></DialogTrigger><DialogContent className="quiet max-h-[calc(100dvh-32px)] gap-5 overflow-y-auto rounded-2xl p-7 max-sm:p-4 sm:max-w-md" aria-describedby={undefined}><DialogTitle className="pr-8 text-xl leading-6 font-semibold tracking-tight">{title}</DialogTitle>{x.told && x.wait.does !== "approve" && <Words>{x.told}</Words>}<Decide {...x} onDone={() => setOpen(false)} /></DialogContent></Dialog>
}
