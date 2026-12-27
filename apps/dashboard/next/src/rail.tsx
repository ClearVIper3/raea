import { useState } from "react"
import { Check, ChevronDown, Layers, MessagesSquare, PanelLeft, Plug, Search, Settings, Share2, Workflow } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import type { Space, Work } from "./live"
import type { Project } from "./model"
import { IconButton, Logo, Tip } from "./parts"

/* what this app doesn't have yet opens where it is today */
const TODAY = [["Chats", "chats", MessagesSquare], ["Share", "share", Share2], ["Connections", "connections", Plug], ["Settings", "settings", Settings]] as const
type Props = { works: Work[]; work: string; onWork: (id: string) => void; spaces: Space[]; projects: Project[]; /** the spaces with something for you */ needs: Set<string>; at?: string; onSpace: (id?: string) => void; onFind: () => void; /** the workflows are open */ flow: boolean; onFlow: () => void; wide: boolean; onWide: (w: boolean) => void }

/** Workspace, search, then one line per client. Folded, it is the same column with only the pictures. */
export function Rail({ works, work, onWork, spaces, projects, needs, at, onSpace, onFind, flow, onFlow, wide, onWide }: Props) {
  const [more, setMore] = useState(false), home = works.find(w => w.id === work) ?? { id: work, name: "", logo: "" }, busy = new Set(projects.filter(p => !p.archived).map(p => p.space))
  const open = spaces.filter(s => busy.has(s.id)), rest = spaces.filter(s => !busy.has(s.id)), shown = more ? [...open, ...rest] : spaces.filter(s => busy.has(s.id) || s.id === at)
  const line = "flex h-12 shrink-0 items-center gap-3 rounded-xl px-2 text-left outline-none transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/50", text = cn("min-w-0 flex-1 truncate", wide ? "max-md:hidden" : "hidden")
  const Line = ({ name, on, dot, children, ...p }: { name: string; on?: boolean; dot?: boolean } & React.ComponentProps<"button">) => {
    const b = <button type="button" aria-label={name} aria-current={on ? "page" : undefined} className={cn(line, on && "bg-foreground/9 font-medium hover:bg-foreground/9")} {...p}>
      <span className="relative grid size-8 shrink-0 place-items-center">{children}{dot && <span className={cn("absolute -top-0.5 -right-0.5 size-3 rounded-full bg-(--go) ring-2 ring-sidebar", wide && "md:hidden")} />}</span>
      <span className={text}>{name}</span>{dot && wide && <span className="mr-1 size-2 rounded-full bg-(--go) max-md:hidden" aria-label="Has something for you" />}
    </button>
    return wide ? b : <Tip name={name} side="right">{b}</Tip>
  }
  const toggle = <IconButton name={wide ? "Close the sidebar" : "Open the sidebar"} side="right" aria-expanded={wide} className={cn("shrink-0 text-muted-foreground max-md:hidden", !wide && "h-10 w-12 rounded-xl")} onClick={() => onWide(!wide)}><PanelLeft className="size-5" /></IconButton>
  return <nav aria-label="Workspace" className={cn("quiet flex shrink-0 gap-1 bg-sidebar p-3 md:h-full md:flex-col", wide ? "md:w-64" : "md:w-[72px]")}>
    <div className="flex shrink-0 items-center gap-1 md:mb-1 max-md:contents"><DropdownMenu>
      <DropdownMenuTrigger asChild><button type="button" aria-label={`Workspace: ${home.name}`} className={cn(line, wide && "md:min-w-0 md:flex-1")}><Logo src={home.logo} name={home.name} className="size-8" /><span className={cn(text, "text-base font-semibold")}>{home.name}</span><ChevronDown className={cn("size-[18px] text-muted-foreground", wide ? "max-md:hidden" : "hidden")} /></button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">{works.map(w => <DropdownMenuItem key={w.id} className="gap-3" onSelect={() => onWork(w.id)}><Logo src={w.logo} name={w.name} className="size-7" /><span className="flex-1">{w.name}</span>{w.id === work && <Check className="size-[18px]" />}</DropdownMenuItem>)}<DropdownMenuSeparator />{TODAY.map(([name, to, Icon]) => <DropdownMenuItem key={to} asChild className="gap-3"><a href={`/#/${to}`}><span className="grid size-7 place-items-center"><Icon className="size-[18px]" /></span>{name}</a></DropdownMenuItem>)}</DropdownMenuContent>
    </DropdownMenu>{wide && toggle}</div>{!wide && toggle}
    <Line name="Search" onClick={onFind}><Search className="size-5" /></Line>
    <Line name="All projects" on={!at && !flow} onClick={() => onSpace()}><Layers className="size-5" /></Line>
    <Line name="Workflow" on={flow} onClick={onFlow}><Workflow className="size-5" /></Line>
    <div className="quiet flex min-h-0 min-w-0 flex-1 gap-1 max-md:overflow-x-auto md:flex-col md:overflow-y-auto">
      {shown.map(s => <Line key={s.id} name={s.name} on={s.id === at} dot={needs.has(s.id)} onClick={() => onSpace(s.id)}><Logo src={s.logo} name={s.name} className="size-8" /></Line>)}
      {rest.length > 0 && <Line name={more ? "Show fewer" : `${rest.length} more`} onClick={() => setMore(!more)}><ChevronDown className={cn("size-5 text-muted-foreground transition-transform", more && "rotate-180")} /></Line>}
    </div>
  </nav>
}
