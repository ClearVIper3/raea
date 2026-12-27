import { useEffect, useRef, useState } from "react"
import { ArrowLeft, Check, Download, ExternalLink, FileText, Film, Folder, FolderSync, Link2, Music, Plus, Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import { away, held, inside, MOST, trail, type FileJson, type FileKind, type Listing } from "./assets"
import type { Live } from "./live"
import { IconButton, Shot } from "./parts"

const ICON = { video: Film, image: FileText, audio: Music, doc: FileText, deck: FileText, link: Link2 }
const KINDS: [string, FileKind[]][] = [["Videos", ["video"]], ["Pictures", ["image"]], ["Documents", ["doc", "deck", "link"]], ["Sound", ["audio"]]]
export function Face({ f }: { f: FileJson }) {
  const Icon = ICON[f.type] ?? FileText, own = f.src && !away(f) && (f.type === "video" || f.type === "image") ? { type: f.type, src: f.src } : undefined, look = "absolute inset-0 size-full"
  const under = <Icon aria-hidden className="absolute inset-0 m-auto size-6 text-muted-foreground" />
  return f.thumb_src ? <Shot cut={{ type: "image", src: f.thumb_src }} className={look} /> : own ? <>{under}<Shot cut={own} className={`${look} bg-transparent`} /></> : under
}
/** One file, large. A synced one is fetched from the app it lives in first. */
function Open({ f, act }: { f: FileJson; act: Pick<Live, "play"> }) {
  const [src, setSrc] = useState(away(f) ? "" : f.src ?? ""), [why, setWhy] = useState("")
  useEffect(() => { if (!away(f) || f.type === "link") return; let live = true; act.play(f.id).then(u => live && setSrc(u), e => live && setWhy(e.message)); return () => { live = false } }, [f.id])
  const page = f.type === "link" || away(f), look = "max-h-[68vh] w-full rounded-xl"
  return <><DialogTitle className="pr-8 text-lg leading-5 font-semibold break-words">{f.name}</DialogTitle>
    {src && f.type === "video" ? <video src={src} controls autoPlay playsInline className={cn(look, "bg-black object-contain!")} /> : src && f.type === "image" ? <img src={src} alt="" className={cn(look, "bg-muted object-contain!")} /> : src && f.type === "audio" ? <audio src={src} controls autoPlay className="w-full" />
      : ["video", "image", "audio"].includes(f.type) ? <div aria-busy={!why} className={cn("relative grid h-60 place-items-center overflow-hidden rounded-xl bg-muted p-5 text-center", !why && "starting")}>{why}</div> : null}
    <div className="flex flex-wrap gap-2">{src && !page && <Button variant="secondary" asChild><a href={src} download={f.name}><Download />Download</a></Button>}{page && f.src && <Button variant="secondary" asChild><a href={f.src} target="_blank" rel="noreferrer"><ExternalLink />Open where it lives</a></Button>}</div></>
}

type Going = { id: number; name: string; bad?: string }
/** A client's files: folders first, then what is in them. Pick some and they go into a new project. */
export function Files({ client, at, act, onAt, onUse }: { client: string; /** a folder, or one file to open */ at?: string; act: Pick<Live, "assets" | "find" | "file" | "store" | "play">; onAt: (id?: string) => void; onUse?: (l: FileJson[]) => void }) {
  const folder = at && !at.startsWith("it-") ? at : undefined, one = at?.startsWith("it-") ? at : undefined
  const [all, setAll] = useState<Listing>(), [hits, setHits] = useState<{ files: FileJson[]; cut: boolean }>(), [q, setQ] = useState(""), [kind, setKind] = useState(""), [picks, setPicks] = useState<FileJson[]>([]), [open, setOpen] = useState<FileJson>(), [why, setWhy] = useState(""), [going, setGoing] = useState<Going[]>([]), [over, setOver] = useState(false), [again, setAgain] = useState(0), box = useRef<HTMLInputElement>(null), next = useRef(0)
  useEffect(() => { let live = true; act.assets(client).then(l => { if (live) { setAll(l); setWhy("") } }, e => live && setWhy(e.message)); return () => { live = false } }, [client, again])
  /* the front has the newest; a folder or a search is asked for, so neither stops at what the front holds */
  const asked = q.trim()
  useEffect(() => { setHits(undefined); if (!folder && !asked) return; let live = true; const t = setTimeout(() => act.find(client, { folder, q: asked }).then(l => live && setHits(l), e => live && setWhy(e.message)), asked ? 250 : 0); return () => { live = false; clearTimeout(t) } }, [client, folder, asked, again])
  useEffect(() => { if (!one) return; let live = true; act.file(one).then(f => live && (f.client ?? "") === client && setOpen(f), () => { }); return () => { live = false } }, [one])
  const here = folder || asked ? hits : all, l = here?.files.filter(f => !kind || KINDS.find(k => k[0] === kind)![1].includes(f.type)) ?? [], folders = all && !asked && !kind ? inside(all.folders, folder) : [], path = trail(all?.folders ?? [], folder), up = path.at(-2)
  const flip = (f: FileJson) => setPicks(p => p.some(x => x.id === f.id) ? p.filter(x => x.id !== f.id) : [...p, f])
  const add = (files: File[]) => void Promise.all(files.map(async file => { const id = next.current++; setGoing(g => [...g, { id, name: file.name }]); try { await act.store(file, client, folder); setGoing(g => g.filter(x => x.id !== id)) } catch (e) { setGoing(g => g.map(x => x.id === id ? { ...x, bad: e instanceof Error ? e.message : String(e) } : x)) } })).then(() => setAgain(n => n + 1))
  return <div className={cn("flex min-h-0 flex-1 flex-col", over && "bg-muted/60")} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }} onDrop={e => { e.preventDefault(); setOver(false); add([...e.dataTransfer.files]) }}>
    <div className="flex shrink-0 flex-wrap items-center gap-2 px-5 pt-1 pb-4 max-md:px-3">
      <label className="flex h-8 w-full max-w-sm items-center gap-2 rounded-lg bg-muted px-2.5 focus-within:ring-3 focus-within:ring-ring/50"><Search aria-hidden className="size-4 text-muted-foreground" /><input name="q" type="search" autoComplete="off" aria-label="Search files" placeholder="Search files" value={q} onChange={e => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-base outline-none" />{q && <button type="button" aria-label="Clear" onClick={() => setQ("")}><X className="size-4" /></button>}</label>
      <div role="group" aria-label="Kind" className="flex flex-wrap gap-1">{KINDS.map(([k]) => <Button key={k} aria-pressed={kind === k} variant={kind === k ? "default" : "ghost"} className="px-2.5" onClick={() => setKind(kind === k ? "" : k)}>{k}</Button>)}</div>
      <span className="ml-auto flex items-center gap-2">{picks.length > 0 && onUse ? <><Button variant="ghost" onClick={() => setPicks([])}>Clear</Button><Button variant="secondary" onClick={() => onUse(picks)}>Start with {picks.length === 1 ? "this file" : `these ${picks.length} files`}</Button></> : <Button variant="secondary" onClick={() => box.current!.click()}><Plus />Add files</Button>}</span>
      <input ref={box} type="file" multiple tabIndex={-1} aria-label="Add files" className="sr-only" onChange={e => { add([...e.target.files!]); e.target.value = "" }} /></div>
    <div className="quiet flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-10 max-md:px-3">
      {folder && <div className="flex items-center gap-1"><IconButton name={up ? up.name : "All assets"} onClick={() => onAt(up?.id)} className="-ml-2"><ArrowLeft /></IconButton><h2 className="min-w-0 truncate text-lg font-semibold">{path.at(-1)?.name}</h2></div>}
      {going.length > 0 && <ul className="flex flex-wrap gap-2">{going.map(g => <li key={g.id} title={g.bad ?? g.name} aria-busy={!g.bad} className={cn("flex h-8 max-w-72 items-center gap-2 rounded-lg bg-muted px-2.5 text-sm", g.bad ? "text-(--bad-ink)" : "starting")}><span className="min-w-0 truncate">{g.bad ? `${g.name} didn’t upload` : g.name}</span>{g.bad && <button type="button" aria-label={`Dismiss ${g.name}`} onClick={() => setGoing(x => x.filter(y => y.id !== g.id))}><X className="size-4" /></button>}</li>)}</ul>}
      {folders.length > 0 && <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-2.5 max-sm:grid-cols-1">{folders.map(f => { const Icon = f.source ? FolderSync : Folder; return <li key={f.id}><button type="button" data-folder={f.id} onClick={() => onAt(f.id)} className="flex h-11 w-full items-center gap-2.5 rounded-xl bg-muted px-3 text-left outline-none transition-colors hover:bg-foreground/10 focus-visible:ring-3 focus-visible:ring-ring"><Icon className="size-4 shrink-0 text-muted-foreground" /><b className="min-w-0 flex-1 truncate font-medium">{f.name}</b><span className="text-sm text-muted-foreground tabular-nums">{held(all!.folders, f)}</span></button></li> })}</ul>}
      {why ? <p role="alert" className="py-10 text-center">{why}</p> : !here ? <div aria-busy className={grid}>{Array.from({ length: 12 }, (_, i) => <span key={i} className="starting aspect-[4/5] rounded-xl bg-muted" />)}</div>
        : !l.length ? !folders.length && <p className="grid flex-1 place-items-center pb-24 text-center text-muted-foreground">{asked || kind ? "Nothing matches." : "Nothing here yet. Drop files in to add them."}</p>
        : <ul className={grid}>{l.map(f => { const on = picks.some(x => x.id === f.id); return <li key={f.id} className="group/item relative min-w-0"><button type="button" data-file={f.id} onClick={() => picks.length ? flip(f) : setOpen(f)} className="block w-full rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring">
          <span className={cn("relative block aspect-[4/5] overflow-hidden rounded-xl bg-muted", on && "shadow-[0_0_0_2px_var(--background),0_0_0_5px_var(--foreground)]")}><Face f={f} /></span><span title={f.name} className="mt-2 block truncate text-sm">{f.name}</span></button>
          {onUse && <button type="button" role="checkbox" aria-checked={on} aria-label={`Pick ${f.name}`} onClick={() => flip(f)} className={cn("absolute top-0 right-0 grid size-9 place-items-center outline-none focus-visible:opacity-100", !on && !picks.length && "opacity-0 group-hover/item:opacity-100 max-lg:opacity-100")}><span className={cn("grid size-5 place-items-center rounded-full border-2 border-white shadow", on ? "bg-foreground text-background" : "bg-black/30")}>{on && <Check className="size-4" strokeWidth={3} />}</span></button>}</li> })}</ul>}
      {here?.cut && <p className="text-center text-sm text-muted-foreground">These are the newest {MOST}. Search{folders.length ? " or open a folder" : ""} for the rest.</p>}
    </div>
    <Dialog open={!!open} onOpenChange={o => { if (!o) { setOpen(undefined); if (one) onAt() } }}><DialogContent className="gap-3 rounded-xl p-5 sm:max-w-xl" aria-describedby={undefined}>{open && <Open key={open.id} f={open} act={act} />}</DialogContent></Dialog>
  </div>
}
const grid = "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-2.5 gap-y-4 max-sm:grid-cols-2"
