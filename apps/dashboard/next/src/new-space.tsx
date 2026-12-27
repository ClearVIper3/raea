import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

/** A new client: a name and where they are online, which is where their logo and colours come from. */
export function NewSpace({ open, onOpen, onMake }: { open: boolean; onOpen: (o: boolean) => void; onMake: (name: string, site: string) => Promise<void> }) {
  const [name, setName] = useState(""), [site, setSite] = useState(""), [busy, setBusy] = useState(false), [why, setWhy] = useState("")
  const end = (o: boolean) => { onOpen(o); if (!o) { setName(""); setSite(""); setWhy("") } }
  return <Dialog open={open} onOpenChange={end}><DialogContent className="gap-3 rounded-xl p-4 sm:max-w-sm" aria-describedby={undefined}><DialogTitle className="text-xl font-semibold">New space</DialogTitle>
    <form className="flex flex-col gap-3" onSubmit={e => { e.preventDefault(); setBusy(true); setWhy(""); onMake(name.trim(), site.trim().replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "")).then(() => end(false), x => setWhy(x instanceof Error ? x.message : String(x))).finally(() => setBusy(false)) }}>
      <Input aria-label="Client’s name" placeholder="Client’s name" autoComplete="off" maxLength={60} value={name} onChange={e => setName(e.target.value)} /><Input aria-label="Their website" placeholder="Their website" autoComplete="off" value={site} onChange={e => setSite(e.target.value)} />
      {why && <p role="alert" className="text-sm text-(--bad-ink)">{why}</p>}<Button type="submit" className="mt-1" disabled={!name.trim() || busy}>Create</Button></form></DialogContent></Dialog>
}
