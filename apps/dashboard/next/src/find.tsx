import { useEffect, useState } from "react"
import { FileText } from "lucide-react"
import { Command, CommandDialog, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import type { Live, Space } from "./live"
import { poster, standing, type Project } from "./model"
import { Logo, Shot } from "./parts"

type Go = (to: { space?: string; project?: string; file?: string }) => void
/** One search for the whole workspace. Clients and projects are found as you type; raea cloud looks inside the files. */
export function Find({ open, onOpen, spaces, projects, act, go }: { open: boolean; onOpen: (o: boolean) => void; spaces: Space[]; projects: Project[]; act: Pick<Live, "search">; go: Go }) {
  const [q, setQ] = useState(""), [found, setFound] = useState<{ q: string; hits: { kind: string; id: string; title: string; sub: string; said?: string; match: boolean }[] }>(), asked = q.trim(), words = asked.toLowerCase().split(/\s+/).filter(Boolean), hit = (t: string) => words.every(w => t.toLowerCase().includes(w))
  useEffect(() => { if (asked.length < 2) return; let live = true; const t = setTimeout(() => act.search(asked).then(hits => live && setFound({ q: asked, hits }), () => live && setFound({ q: asked, hits: [] })), 250); return () => { live = false; clearTimeout(t) } }, [asked])
  const home = (p: Project) => spaces.find(s => s.id === p.space), close: Go = to => { onOpen(false); setQ(""); go(to) }, /* raea cloud answers with the nearest it has, however far off, and says which of them match */ hits = found?.q === asked ? found.hits.filter(h => h.match || hit(h.title)) : []
  const S = words.length ? spaces.filter(s => hit(s.name)).slice(0, 5) : [], near = projects.filter(p => hit(`${p.name} ${home(p)?.name ?? ""}`)).sort((a, b) => b.at - a.at), meant = hits.flatMap(h => h.kind === "project" ? projects.filter(p => p.id === h.id) : [])
  const P = [...new Set([...near, ...meant])].slice(0, 7), F = hits.filter(h => h.kind === "item").slice(0, 7), two = (a: string, b: string) => <span className="min-w-0 flex-1"><b className="block truncate font-medium">{a}</b><span className="block truncate text-muted-foreground">{b}</span></span>
  return <CommandDialog open={open} onOpenChange={o => { onOpen(o); if (!o) setQ("") }} title="Search" description="Search clients, projects and files" className="top-[12vh] sm:max-w-xl">
    <Command shouldFilter={false}><CommandInput value={q} onValueChange={setQ} placeholder="Search clients, projects and files" /><CommandList className="mt-1 max-h-[60vh]">
      {!S.length && !P.length && !F.length && <p className="px-2.5 py-8 text-center text-muted-foreground">{asked.length > 1 && found?.q !== asked ? "Looking" : asked ? "Nothing matches." : "Nothing here yet."}</p>}
      {S.length > 0 && <CommandGroup heading="Clients">{S.map(s => <CommandItem key={s.id} value={"s" + s.id} onSelect={() => close({ space: s.id })}><Logo src={s.logo} name={s.name} className="size-6" />{s.name}</CommandItem>)}</CommandGroup>}
      {P.length > 0 && <CommandGroup heading="Projects">{P.map(p => { const c = poster(p); return <CommandItem key={p.id} value={"p" + p.id} className="min-h-11" onSelect={() => close({ project: p.id })}>{c ? <Shot cut={c} className="size-8 rounded-lg object-cover" /> : <Logo src={home(p)?.logo ?? ""} name={home(p)?.name ?? p.name} />}{two(p.name, [home(p)?.name, standing(p).text].filter(Boolean).join(", "))}</CommandItem> })}</CommandGroup>}
      {F.length > 0 && <CommandGroup heading="Files">{F.map(h => <CommandItem key={h.id} value={"f" + h.id} className="min-h-11" onSelect={() => close({ file: h.id })}><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted"><FileText className="size-4 text-muted-foreground" /></span>{two(h.title, h.said ? `“${h.said}”` : h.sub)}</CommandItem>)}</CommandGroup>}
    </CommandList></Command></CommandDialog>
}
