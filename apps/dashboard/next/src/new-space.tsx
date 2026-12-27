import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Fields } from "./goal"
import type { Aim } from "./kpis"

/** A new client: a name and where they are online, which is where their logo and colours come from. */
export function NewSpace({ open, onOpen, onMake }: { open: boolean; onOpen: (o: boolean) => void; onMake: (name: string, site: string, goal?: Aim) => Promise<void> }) {
  const [name, setName] = useState(""), [site, setSite] = useState(""), [goal, setGoal] = useState<Aim>(), [busy, setBusy] = useState(false), [why, setWhy] = useState("")
  const end = (o: boolean) => { onOpen(o); if (!o) { setName(""); setSite(""); setGoal(undefined); setWhy("") } }
  return <Dialog open={open} onOpenChange={end}><DialogContent className="gap-3 rounded-xl p-4 sm:max-w-sm" aria-describedby={undefined}><DialogTitle className="text-lg font-semibold">New space</DialogTitle>
    <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); setBusy(true); setWhy(""); onMake(name.trim(), site.trim().replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""), goal).then(() => end(false), x => setWhy(x instanceof Error ? x.message : String(x))).finally(() => setBusy(false)) }}>
      <Input aria-label="Client’s name" placeholder="Client’s name" autoComplete="off" maxLength={60} value={name} onChange={e => setName(e.target.value)} /><Input aria-label="Their website" placeholder="Their website" autoComplete="off" value={site} onChange={e => setSite(e.target.value)} />
      <h3 className="mt-1 text-sm font-medium">What counts as working for them?</h3><Fields aim={goal} onChange={setGoal} />
      {why && <p role="alert" className="text-sm text-(--bad-ink)">{why}</p>}<Button type="submit" className="mt-1" disabled={!name.trim() || busy}>Create</Button></form></DialogContent></Dialog>
}
