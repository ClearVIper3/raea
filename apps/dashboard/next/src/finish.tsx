import { useState } from "react"
import { Check, Circle, Undo2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import { Asked, Mail, mail } from "./decide"
import { and, newest, things, within, type Cut, type Project } from "./model"
import { sayable, type Reply } from "./wait"

/** Two marks a person can leave on a video, a row or everything. A mark is only a mark: nothing leaves until somebody sends it. */
export function MarkAs({ p, cuts, onMark, className }: { p: Project; cuts: Cut[]; onMark: (s: "approved" | "changes") => void; className?: string }) {
  const free = cuts.filter(c => c.status !== "changing"), all = (s: string) => free.length > 0 && free.every(c => c.status === s), n = free.length > 1 ? ` ${free.length}` : ""
  const quiet = (text: string) => <p className={cn("flex h-11 items-center justify-center truncate text-[15px] text-muted-foreground", className)}>{text}</p>
  if (cuts.length && !free.length) return quiet(cuts.every(c => c.of !== c.id) ? "There is a newer version" : `${p.maker ?? "raea"} is changing ${cuts.length > 1 ? "these" : "this one"}`)
  if (!p.open) return quiet(p.halt === "stopped" ? "Stopped" : p.halt ? "Couldn’t finish" : all("approved") ? "Approved" : p.wait ? "" : `${p.maker ?? "raea"} is working`)
  if (p.wait?.does === "seen") return quiet("Only to look at")
  return <div role="group" aria-label="Mark" className={cn("@container", className)}><div className="grid grid-cols-2 gap-2 @max-[300px]:grid-cols-[1.35fr_1fr]">{([["changes", "Needs changes", Undo2], ["approved", all("approved") ? "Approved" : "Approve", Check]] as const).map(([s, name, Icon]) => <Button key={s} type="button" variant="secondary" aria-pressed={all(s)} onClick={() => onMark(s)} className={cn("h-11 min-w-0 @max-[300px]:px-2 @max-[300px]:[&_svg]:hidden", all(s) && (s === "approved" ? "bg-(--good) text-white hover:bg-(--good)/90" : "bg-foreground text-background hover:bg-foreground/90"))}><Icon /><span className="truncate">{name}{!all(s) && n && <span className="@max-[300px]:hidden">{n}</span>}</span></Button>)}</div></div>
}

const Row = ({ icon, name, children, className }: { icon: React.ReactNode; name: string; children?: React.ReactNode; className?: string }) => <li className="flex gap-4"><span className={cn("grid size-10 shrink-0 place-items-center rounded-full bg-muted", className)}>{icon}</span><div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5"><b className="text-[17px] leading-6 font-semibold">{name}</b>{children}</div></li>
const small = "text-[15px] leading-6 text-muted-foreground text-pretty"

/** The step that moves a project on. It says what happens to each part, and asks only for what is missing. The rules are
 *  raea cloud's (cut-review.ts sending): everything approved moves it on; otherwise what needs changes goes back alone. */
export function Finish({ p, guest, onSend }: { p: Project; guest?: boolean; onSend: (r: Reply) => Promise<boolean> }) {
  const [open, setOpen] = useState(false), [say, setSay] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState<Record<string, string>>({}), [email, setEmail] = useState(mail.get), by = p.maker ?? "raea"
  if (!p.open || !p.cuts.length) return null
  const cuts = newest(p), ok = cuts.filter(c => c.status === "approved"), no = cuts.filter(c => c.status === "changes"), rest = cuts.filter(c => c.status === "review")
  /* everything approved is a yes, and a yes answers what the step asks */
  const yes = !no.length && !rest.length, asks = yes ? p.wait?.asks ?? [] : [], post = yes && !!p.wait?.email
  const blank = no.filter(c => !p.notes.some(n => !n.done && !n.re && !n.sent && within(c, n.on))), names = (l: Cut[]) => l.length > 3 ? things(p, l.length) : and(l.map(c => c.name))
  const ready = (no.length > 0 || (ok.length > 0 && !rest.length)) && (!blank.length || !!say.trim()) && (!yes || !p.wait || sayable(p.wait, { yes, said, email })), it = (l: Cut[]) => l.length === 1 ? "it" : "them"
  const send = async () => { setBusy(true); if (post) mail.keep(email); const sent = await onSend({ yes, note: say.trim(), ...(asks.length && { said }), ...(post && { email }) }); setBusy(false); if (sent) { setOpen(false); setSay("") } }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button>{guest ? "Send feedback" : "Finish review"}</Button></DialogTrigger>
    <DialogContent className="quiet max-h-[calc(100dvh-32px)] gap-7 overflow-y-auto rounded-3xl p-7 max-sm:p-5 sm:max-w-md" aria-describedby={undefined}><DialogTitle className="pr-8 text-2xl leading-8 font-semibold tracking-tight">{guest ? "Send your feedback" : "Finish this review"}</DialogTitle>
      {!ok.length && !no.length ? <p className="text-[17px] leading-7">Nothing is marked yet. Mark each one as approved or needs changes, or pick a whole row.</p> : <ul className="flex flex-col gap-6">
        {ok.length > 0 && <Row icon={<Check className="size-5" />} name={`${things(p, ok.length)} approved`} className="bg-(--good) text-white"><p className={small}>{no.length ? `${by} leaves ${it(ok)} as ${ok.length === 1 ? "it is" : "they are"}.` : rest.length ? `${ok.length === 1 ? "It waits" : "They wait"} here until the rest are marked.` : guest ? `${by} takes it from here.` : "The project moves on to its next step."}</p></Row>}
        {no.length > 0 && <Row icon={<Undo2 className="size-5" />} name={`${things(p, no.length)} need${no.length === 1 ? "s" : ""} changes`}><p className={small}>{by} starts on {it(no)} right away, then {no.length === 1 ? "it comes" : "they come"} back to you.</p>
          {blank.length > 0 && <label className="flex flex-col gap-2 text-[15px] leading-6 font-medium">What should change in {names(blank)}?<Textarea value={say} onChange={e => setSay(e.target.value)} className="min-h-20 rounded-xl text-base! font-normal" /></label>}</Row>}
        {rest.length > 0 && <Row icon={<Circle className="size-5" />} name={`${things(p, rest.length)} not marked`}><p className={small}>{no.length ? `${rest.length === 1 ? "It stays" : "They stay"} as ${rest.length === 1 ? "it is" : "they are"}, to review next time.` : `Mark ${it(rest)} to send this on.`}</p></Row>}</ul>}
      {asks.map(a => <Asked key={a.key} ask={a} value={said[a.key] ?? a.preset ?? ""} onChange={v => setSaid(s => ({ ...s, [a.key]: v }))} />)}{post && ok.length > 0 && <Mail value={email} onChange={setEmail} />}
      <div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setOpen(false)}>Keep reviewing</Button><Button disabled={!ready || busy} onClick={() => void send()} className="min-w-24">{busy ? "Sending" : "Send"}</Button></div></DialogContent></Dialog>
}
