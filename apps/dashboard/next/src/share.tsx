import { useState } from "react"
import { Copy, ExternalLink, Link2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import type { Live, LinkJson } from "./live"
import { IconButton } from "./parts"

const DAY = 86400000, day = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })
/** The client's link to a project: copied in one press, and what it asks for. Each change is saved as it is made. */
export function Share({ id, act }: { id: string; act: Pick<Live, "link" | "relink"> }) {
  const [l, setL] = useState<LinkJson>(), [why, setWhy] = useState(""), [copied, setCopied] = useState(false), [sure, setSure] = useState(false), [asks, setAsks] = useState(false)
  const does = (go: Promise<LinkJson>) => { setWhy(""); void go.then(x => { setL(x); setAsks(x.has_password) }, e => setWhy(e instanceof Error ? e.message : String(e))) }, put = (x: Parameters<Live["relink"]>[1]) => does(act.relink(id, x)), row = "flex min-h-8 items-center justify-between gap-3 text-sm"
  const copy = (url: string) => void navigator.clipboard.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600) }, () => setWhy(url))
  return <Popover onOpenChange={o => { setSure(false); setWhy(""); if (o) does(act.link(id)) }}><PopoverTrigger asChild><Button variant="ghost" aria-label="Client link" title="Client link" className="max-sm:px-2"><Link2 /><span className="max-sm:hidden">Client link</span></Button></PopoverTrigger>
    <PopoverContent align="end" className="flex w-80 flex-col gap-3 rounded-xl p-3">{why && <p role="alert" className="text-sm break-all text-(--bad-ink)">{why}</p>}{!l ? !why && <span aria-busy className="starting h-9 rounded-lg bg-muted" /> : <>
      <div className="flex gap-1.5"><Button className="flex-1" onClick={() => copy(l.url)}><Copy />{copied ? "Copied" : "Copy the link"}</Button><IconButton name="Open it" variant="secondary" asChild><a href={l.url} target="_blank" rel="noreferrer"><ExternalLink /></a></IconButton></div>
      <div className="flex flex-col gap-1.5"><label className={row}>Ask for a password<Switch checked={asks} onCheckedChange={o => { setAsks(o); if (!o && l.has_password) put({ password: null }) }} /></label>
        {asks && <form className="flex gap-1.5" onSubmit={e => { e.preventDefault(); const f = e.currentTarget, p = String(new FormData(f).get("password")).trim(); if (p) { put({ password: p }); f.reset() } }}><Input name="password" aria-label="Password" autoComplete="off" minLength={4} maxLength={200} placeholder={l.has_password ? "Set. Type a new one to change it" : "At least 4 characters"} className="min-w-0 flex-1" /><Button type="submit" variant="secondary">Set</Button></form>}
        <div className={row}><span>Works until</span><Select value={l.expires_at ? "on" : "always"} onValueChange={v => v !== "on" && put({ expires_at: v === "always" ? null : Date.now() + +v * DAY })}><SelectTrigger aria-label="Works until" className="border-transparent bg-muted dark:bg-muted"><SelectValue>{l.expires_at ? day(l.expires_at) : "Always"}</SelectValue></SelectTrigger><SelectContent align="end">{l.expires_at && <SelectItem value="on">{day(l.expires_at)}</SelectItem>}<SelectItem value="always">Always</SelectItem>{[7, 30, 90].map(n => <SelectItem key={n} value={String(n)}>{day(Date.now() + n * DAY)}</SelectItem>)}</SelectContent></Select></div>
        <label className={row}>Show the work as it happens<Switch checked={l.show_work} onCheckedChange={show_work => put({ show_work })} /></label></div>
      {sure ? <div className="flex flex-col gap-2 rounded-lg bg-muted p-2.5 text-sm"><p>The link you sent stops working at once.</p><div className="flex gap-1.5"><Button size="sm" variant="destructive" onClick={() => { setSure(false); does(act.relink(id)) }}>Replace it</Button><Button size="sm" variant="ghost" onClick={() => setSure(false)}>Keep it</Button></div></div> : <Button variant="ghost" size="sm" className="self-start text-muted-foreground" onClick={() => setSure(true)}>Replace this link</Button>}</>}</PopoverContent></Popover>
}
