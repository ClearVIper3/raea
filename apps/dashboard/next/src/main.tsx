// raea cloud's app. The address says where you are: #w/<workspace>, #c/<client>, #projects/<project>, #new/<client>/<workflow>,
// #files/<client>/<folder or file>, #learn/<client>, #workflow/<workflow>. Nothing links to
// this page yet; today's dashboard stays the front page until the switch.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { api, onSignedOut, workspaceIs } from "/transport.js"
import { Button } from "@/components/ui/button"
import { TooltipProvider } from "@/components/ui/tooltip"
import { footageOf } from "./assets"
import { Files } from "./files"
import { Find } from "./find"
import { Learning } from "./learning"
import { live } from "./live"
import { needsYou, type View } from "./model"
import { Form, Kinds } from "./new"
import { Project } from "./project"
import { Rail } from "./rail"
import { Space } from "./space"
import type { Draft } from "./tree"
import { Workflows } from "./workflow"
import { SpaceHead, type Tab } from "./space-head"
import { flowsFor, type Folder } from "./start"
import "./next.css"

const KEPT = "board-ws" // the workspace today's dashboard was left on, so both open the same one
let ws = localStorage.getItem(KEPT) ?? ""
workspaceIs(() => ws)
onSignedOut(() => { location.href = "/" })
const store = live(api, id => { ws = id; localStorage.setItem(KEPT, id) })
const read = () => { const [kind = "", id = "", flow = ""] = location.hash.replace(/^#\/?/, "").split("/"); return { kind, id: decodeURIComponent(id), flow: decodeURIComponent(flow) } }
const go = (to: string) => { location.hash = to }

const NONE: Draft = {}
function App() {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const s = useSyncExternalStore(store.on, store.get), [at, setAt] = useState(read), [wide, setWide] = useState(innerWidth >= 1200), [inside, setInside] = useState(false), [failed, setFailed] = useState(""), [missing, setMissing] = useState(""), [views, setViews] = useState<Record<string, View>>({}), from = useRef(""), [finding, setFinding] = useState(false), [given, setGiven] = useState<{ client: string; l: Folder[] }>()
  const begin = useCallback(() => { setFailed(""); store.start(ws).catch(e => setFailed(e.message)) }, [])
  useEffect(begin, [begin])
  useEffect(() => { const on = () => setAt(read()); addEventListener("hashchange", on); return () => removeEventListener("hashchange", on) }, [])
  const id = at.kind === "projects" ? at.id : "", card = s.projects.find(p => p.id === id), project = card && { ...card, view: views[id] ?? card.view }
  const space = s.spaces.find(x => x.id === (id ? project?.space : at.kind === "c" || at.kind === "new" || at.kind === "files" || at.kind === "learn" ? at.id : "")), work = s.works.find(w => w.id === s.work), home = { id: "", name: work?.name ?? "", logo: work?.logo ?? "" }
  /* what is on screen is read again while somebody looks at it, never behind their back */
  useEffect(() => { if (!s.ready || !id) return; setMissing(""); store.read(id).catch(e => setMissing(e.message)) }, [id, s.ready, s.work])
  useEffect(() => { if (!s.ready) return; const t = setInterval(() => { if (document.hidden || document.querySelector("[role=dialog]")) return; void (id ? store.read(id) : store.list()).catch(() => { }) }, 15000); return () => clearInterval(t) }, [id, s.ready])
  useEffect(() => { if (!s.trouble) return; const t = setTimeout(store.heard, 7000); return () => clearTimeout(t) }, [s.trouble])
  useEffect(() => { document.title = [project?.name ?? space?.name, home.name || "raea cloud"].filter(Boolean).join(" · ") }, [project?.name, space?.name, home.name])
  const open = (p: string) => { from.current = location.hash; go(`projects/${p}`) }, back = () => go(from.current.replace(/^#/, "") || (space ? `c/${space.id}` : ""))
  const can = flowsFor(s.flows, space?.id), making = at.kind === "new", flow = making ? can.find(f => f.id === at.flow) ?? (can.length === 1 ? can[0] : undefined) : undefined, start = (f = "") => go(`new/${space?.id ?? ""}${f && `/${f}`}`)
  useEffect(() => { const on = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setFinding(f => !f) } }; addEventListener("keydown", on); return () => removeEventListener("keydown", on) }, [])
  /* files picked for a new project are for that one: anywhere else, they are let go */
  useEffect(() => { if (at.kind !== "new") setGiven(undefined) }, [at.kind])
  const files = at.kind === "files", learn = at.kind === "learn" && !!space, tab = (t: Tab) => go(`${t}/${space?.id ?? ""}`)
  const note = (text: string, name: string, act: () => void) => <div className="grid h-full place-items-center p-6"><div className="flex max-w-sm flex-col items-center gap-4 text-center"><p className="text-lg leading-7">{text}</p><Button onClick={act}>{name}</Button></div></div>
  if (failed) return note(failed, "Try again", begin)
  return <TooltipProvider delayDuration={250}><div className="flex h-full max-md:flex-col">
    <Rail works={s.works} work={s.work} onWork={w => { from.current = ""; go(""); void store.enter(w).catch(e => setFailed(e.message)) }} spaces={s.spaces} projects={s.projects} needs={new Set(s.projects.filter(needsYou).map(p => p.space))} at={space?.id} onSpace={x => go(files ? `files/${x ?? ""}` : x ? `${learn ? "learn" : "c"}/${x}` : "")} onFind={() => setFinding(true)} flow={at.kind === "workflow"} onFlow={() => go("workflow")} wide={id ? inside : wide} onWide={id ? setInside : setWide} />
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">{id
      ? project ? <Project key={id} project={project} space={space ?? home} me={{ name: s.me.name, pic: s.people.find(p => p.email === s.me.email)?.pic ?? "" }} act={store} onView={v => setViews(l => ({ ...l, [id]: v }))} onBack={back} /> : missing ? note(missing, "All projects", () => go("")) : null
      : making && s.ready ? flow ? <Form key={flow.id + at.id} flow={flow} space={space} spaces={s.spaces} given={given?.client === (space?.id ?? "") ? given.l : undefined} act={store} onStarted={p => { from.current = space ? `c/${space.id}` : ""; go(`projects/${p}`) }} onBack={() => can.length > 1 ? start() : go(space ? `c/${space.id}` : "")} />
        : <Kinds space={space} flows={s.flows} projects={s.projects} onPick={start} onBack={() => go(space ? `c/${space.id}` : "")} />
      : at.kind === "workflow" ? s.ready && <Workflows key={s.work} trees={s.trees} first={at.id || undefined} spaces={s.spaces} people={s.people} projects={s.projects} draft={drafts[s.work] ?? NONE} setDraft={u => setDrafts(x => ({ ...x, [s.work]: u(x[s.work] ?? NONE) }))} act={store} onOpen={w => history.replaceState(null, "", `#workflow${w ? `/${w}` : ""}`)} />
      : <><SpaceHead space={files && !space ? { ...home, name: "Shared by every client" } : space ?? home} tab={files ? "files" : learn ? "learn" : "c"} onTab={tab} onGoal={space && (g => void store.goal(space.id, g))} onNew={can.length ? () => start() : undefined} />{files ? s.ready && <Files key={space?.id ?? ""} client={space?.id ?? ""} at={at.flow || undefined} act={store} onAt={f => go(`files/${space?.id ?? ""}${f ? `/${f}` : ""}`)} onUse={can.length ? l => { setGiven({ client: space?.id ?? "", l: footageOf(l) }); start() } : undefined} /> : learn ? <Learning key={space.id} client={space.id} act={store} onOpen={open} /> : <Space key={space?.id ?? ""} space={space} spaces={s.spaces} projects={space ? s.projects.filter(p => p.space === space.id) : s.projects} ready={s.ready} act={store} onOpen={open} />}</>}</div>
    <Find open={finding} onOpen={setFinding} spaces={s.spaces} projects={s.projects} act={store} go={to => { if (to.project) open(to.project); else if (to.file) void store.file(to.file).then(f => go(`files/${f.client ?? ""}/${f.id}`), () => { }); else go(`c/${to.space}`) }} />
    {s.trouble && <div role="alert" className="fixed bottom-24 left-1/2 z-50 flex max-w-[calc(100vw-32px)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-foreground py-2.5 pr-3 pl-5 text-sm font-medium text-background">{s.trouble}<button type="button" className="rounded-full px-2 py-1 font-semibold underline underline-offset-4" onClick={store.heard}>OK</button></div>}
  </div></TooltipProvider>
}
createRoot(document.getElementById("root")!).render(<App />)
