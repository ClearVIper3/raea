// A client's review link: the project's own page, for someone without an account. raea cloud serves this with the link's
// state in the page (raea-platform's review-shell.ts); the name is asked for once, before anything is shown.
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { Check, Download, Link2 } from "lucide-react"
import { fetchUrl, steady } from "/transport.js"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Pic } from "./cat"
import { guestApi, nextRound, wholeOf, type LinkState } from "./link"
import { live, type Api } from "./live"
import type { View } from "./model"
import { commentsOf } from "./export"
import { Logo, Shot } from "./parts"
import { Project } from "./project"
import "./next.css"

const LINK = location.origin + location.pathname.replace(/\/+$/, ""), NAME = "raea.review.name", first: LinkState | null = JSON.parse(document.getElementById("state")?.textContent || "null")
const call: Api = async (path, init) => {
  const r = await fetchUrl(LINK + path, { ...init, credentials: "same-origin", headers: typeof init?.body === "string" ? { "content-type": "application/json" } : {} }), j = await r.text().then(t => JSON.parse(steady(t))).catch(() => ({}))
  // the password it was opened with was changed: the page asks for the new one
  if (r.status === 401) location.reload()
  if (!r.ok) throw Object.assign(new Error(j?.error?.message || String(r.status)), { status: r.status })
  return j
}
const clean = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 80)
const keepAs = (name: string, text: string) => { const a = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" })); a.href = url; a.download = name.replace(/[\\/:*?"<>|\s]+/g, " "); a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000) }
const Center = ({ children }: { children: React.ReactNode }) => <main className="grid h-full place-items-center overflow-y-auto p-5">{children}</main>
const NameBox = ({ name = "", go, onName }: { name?: string; go: string; onName: (n: string) => void }) => <form className="flex w-full flex-col gap-2.5" onSubmit={e => { e.preventDefault(); const n = clean(new FormData(e.currentTarget).get("name")); if (n) onName(n) }}><label htmlFor="name" className="text-base font-medium">Your name</label><Input id="name" name="name" autoFocus required maxLength={80} autoComplete="name" defaultValue={name} className="h-9 text-base!" /><Button type="submit" className="h-9 text-base">{go}</Button></form>

function Guest({ s0 }: { s0: LinkState }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME) ?? ""), [link, setLink] = useState(s0), [gone, setGone] = useState(""), [view, setView] = useState<View>(), [copied, setCopied] = useState(false), id = s0.project.id
  const store = useMemo(() => live(guestApi(call, () => localStorage.getItem(NAME) ?? "", setLink), undefined, true), []), s = useSyncExternalStore(store.on, store.get), p0 = s.projects.find(p => p.id === id)
  const page = link.brand?.page, from = { id: "", name: page?.from.name || "Review", logo: page?.from.logo ?? "" }, maker = page?.from.name || "The team", next = nextRound(link)
  const read = () => store.read(id).catch((e: Error & { status?: number }) => { if (e.status === 404 || e.status === 410) setGone(e.message) })
  useEffect(() => { document.title = `${s0.project.title} · ${from.name}` }, [])
  useEffect(() => { if (!name) return; store.am(name); void read(); const again = () => { if (!document.hidden && !document.querySelector("[role=dialog]")) void read() }, t = setInterval(again, 10000); document.addEventListener("visibilitychange", again); return () => { clearInterval(t); document.removeEventListener("visibilitychange", again) } }, [name])
  useEffect(() => { if (!s.trouble) return; const t = setTimeout(store.heard, 7000); return () => clearTimeout(t) }, [s.trouble])
  const keep = (n: string) => { localStorage.setItem(NAME, n); setName(n) }
  if (gone) return <Center><p className="max-w-sm text-center text-lg leading-6">{gone}</p></Center>
  const still = wholeOf(s0).reports?.at(-1)?.names?.findIndex(n => /\.(png|jpe?g|webp|mp4|mov|webm)$/i.test(n)) ?? -1, src = still < 0 ? "" : s0.view.reports.at(-1)?.links?.[still] ?? "", film = /\.(mp4|mov|webm)$/i.test(wholeOf(s0).reports?.at(-1)?.names?.[still] ?? "")
  if (!name) return <Center><div className="flex w-full max-w-sm flex-col items-center gap-5">
    {src && <Shot cut={{ src, type: film ? "video" : "image" }} className="h-64 w-36 rounded-xl object-cover" />}
    <div className="flex flex-col items-center gap-2.5 text-center"><span className="flex items-center gap-2 text-base text-muted-foreground"><Logo src={from.logo} name={from.name} className="size-5.5" />{maker} sent you this to review</span><h1 className="text-xl leading-6 font-semibold tracking-tight text-balance">{s0.project.title}</h1></div>
    <NameBox go="Open review" onName={keep} /></div></Center>
  const you = <Popover><PopoverTrigger asChild><button type="button" aria-label={`You are ${name}`} className="shrink-0 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"><Pic f={{ name, pic: "" }} className="size-8" /></button></PopoverTrigger><PopoverContent align="end" className="flex w-72 flex-col gap-3 rounded-xl p-3"><NameBox name={name} go="Save" onName={keep} /><Button variant="secondary" onClick={() => { void navigator.clipboard?.writeText(LINK).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) }, () => { }) }}>{copied ? <Check /> : <Link2 />}{copied ? "Copied" : "Copy link"}</Button>{p0 && p0.notes.length > 0 && <Button variant="secondary" onClick={() => keepAs(`${p0.name} comments.csv`, commentsOf(p0))}><Download />Download comments</Button>}{page?.raea && <p className="text-center text-sm text-muted-foreground">Made with raea cloud</p>}</PopoverContent></Popover>
  return <TooltipProvider delayDuration={250}>{p0?.whole ? <Project project={{ ...p0, maker, locked: !link.downloads, view: view ?? p0.view }} space={from} me={{ name, pic: "" }} act={store} guest watch={link.work} end={<>{next && <Button asChild><a href={next.url}>See the new version</a></Button>}{you}</>} onView={setView} onBack={() => { }} /> : <Center><span aria-label="Opening" className="starting h-1.5 w-24 rounded-full bg-foreground/10" /></Center>}
    {s.trouble && <div role="alert" className="fixed bottom-24 left-1/2 z-50 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-2.5 rounded-xl bg-foreground py-2.5 pr-3 pl-5 text-sm font-medium text-background">{s.trouble}<button type="button" className="rounded-full px-2 py-1 font-semibold underline underline-offset-4" onClick={store.heard}>OK</button></div>}</TooltipProvider>
}
createRoot(document.getElementById("root")!).render(first ? <Guest s0={first} /> : <Center><div className="flex max-w-sm flex-col gap-2 text-center"><h1 className="text-xl font-semibold">This link isn’t available</h1><p className="text-muted-foreground">Ask whoever sent it for a new one.</p></div></Center>)
