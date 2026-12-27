import { useState } from "react"
import { Check, ChevronDown, Layers, LibraryBig, Lightbulb, MessagesSquare, PanelLeft, Plus, Search, Settings, Share2, Workflow } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import type { Space, Work } from "./live"
import { today } from "./old"
import type { Project } from "./model"
import { IconButton, Logo, Tip } from "./parts"

/* what this app doesn't have yet opens where it is today */
const TODAY = [["Ideate", "ideate", Lightbulb], ["Chats", "chats", MessagesSquare], ["Share", "share", Share2]] as const
export type Page = "workflow" | "library" | "settings"
const PAGES = [["workflow", "Workflow", Workflow], ["library", "Library", LibraryBig], ["settings", "Settings", Settings]] as const
type Props = { works: Work[]; work: string; onWork: (id: string) => void; spaces: Space[]; projects: Project[]; /** the spaces with something for you */ needs: Set<string>; at?: string; onSpace: (id?: string) => void; onFind: () => void; onNew: () => void; /** the workspace’s own page that is open, if one is */ page?: Page; onPage: (p: Page) => void; wide: boolean; onWide: (w: boolean) => void }

/** Workspace, search, then one line per client, and the workspace’s own pages at the foot. Folded, it is the same column with only the pictures. */
export function Rail({ works, work, onWork, spaces, projects, needs, at, onSpace, onFind, onNew, page, onPage, wide, onWide }: Props) {
  const [more, setMore] = useState(false), home = works.find(w => w.id === work) ?? { id: work, name: "", logo: "" }, busy = new Set(projects.filter(p => !p.archived).map(p => p.space))
  /* with nothing going on anywhere, every client is worth a line */
  const near = busy.size ? spaces.filter(s => busy.has(s.id) || s.id === at) : spaces, rest = spaces.filter(s => !near.includes(s)), shown = more ? [...near, ...rest] : near
  const line = "flex h-9 shrink-0 items-center gap-2 rounded-lg px-1.5 text-left text-sm outline-none transition-colors hover:bg-foreground/6 focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-10 max-md:px-2.5", text = cn("min-w-0 flex-1 truncate", wide ? "max-md:hidden" : "hidden")
  const Line = ({ name, on, dot, children, ...p }: { name: string; on?: boolean; dot?: boolean } & React.ComponentProps<"button">) => {
    const b = <button type="button" aria-label={name} aria-current={on ? "page" : undefined} className={cn(line, on && "bg-foreground/9 font-medium hover:bg-foreground/9")} {...p}>
      <span className="relative grid size-5 shrink-0 place-items-center">{children}{dot && <span className={cn("absolute -top-0.5 -right-0.5 size-2 rounded-full bg-(--go) ring-2 ring-sidebar", wide && "md:hidden")} />}</span>
      <span className={text}>{name}</span>{dot && wide && <span className="mr-1 size-1.5 rounded-full bg-(--go) max-md:hidden" aria-label="Has something for you" />}
    </button>
    return wide ? b : <Tip name={name} side="right">{b}</Tip>
  }
  const icon = "size-4 text-muted-foreground in-aria-[current=page]:text-foreground"
  const toggle = <IconButton name={wide ? "Close the sidebar" : "Open the sidebar"} side="right" aria-expanded={wide} className="shrink-0 text-muted-foreground aria-expanded:bg-transparent hover:bg-foreground/6! max-md:hidden" onClick={() => onWide(!wide)}><PanelLeft /></IconButton>
  return <nav aria-label="Workspace" className={cn("quiet flex shrink-0 gap-0.5 bg-sidebar p-2 shadow-[inset_0_-1px_0_var(--border)] md:h-full md:flex-col md:shadow-[inset_-1px_0_0_var(--border)]", wide ? "md:w-56" : "md:w-12")}>
    <div className="flex shrink-0 items-center gap-0.5 md:mb-2 max-md:contents"><DropdownMenu>
      <DropdownMenuTrigger asChild><button type="button" aria-label={`Workspace: ${home.name}`} className={cn(line, wide && "md:min-w-0 md:flex-1")}><Logo src={home.logo} name={home.name} className="size-5 rounded-md" /><span className={cn(text, "font-semibold")}>{home.name}</span><ChevronDown className={cn("size-3.5 text-muted-foreground", wide ? "max-md:hidden" : "hidden")} /></button></DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">{works.map(w => <DropdownMenuItem key={w.id} className="gap-2" onSelect={() => onWork(w.id)}><Logo src={w.logo} name={w.name} className="size-5 rounded-md" /><span className="flex-1">{w.name}</span>{w.id === work && <Check />}</DropdownMenuItem>)}<DropdownMenuSeparator />{TODAY.map(([name, to, Icon]) => <DropdownMenuItem key={to} asChild className="gap-2"><a href={today(to)}><span className="grid size-5 place-items-center"><Icon /></span>{name}</a></DropdownMenuItem>)}</DropdownMenuContent>
    </DropdownMenu>{wide && toggle}</div>{!wide && toggle}
    <Line name="Search" onClick={onFind}><Search className={icon} /></Line>
    <Line name="All projects" on={!at && !page} onClick={() => onSpace()}><Layers className={icon} /></Line>
    <div className="quiet flex min-h-0 min-w-0 flex-1 gap-0.5 max-md:overflow-x-auto md:mt-3 md:flex-col md:overflow-y-auto">
      {shown.map(s => <Line key={s.id} name={s.name} on={s.id === at && !page} dot={needs.has(s.id)} onClick={() => onSpace(s.id)}><Logo src={s.logo} name={s.name} className="size-5 rounded-md" /></Line>)}
      {rest.length > 0 && <Line name={more ? "Show fewer" : `${rest.length} more`} onClick={() => setMore(!more)}><ChevronDown className={cn(icon, "transition-transform", more && "rotate-180")} /></Line>}
      <Line name="New space" onClick={onNew}><Plus className={icon} /></Line>
    </div>
    {PAGES.map(([id, name, Icon]) => <Line key={id} name={name} on={page === id} onClick={() => onPage(id)}><Icon className={icon} /></Line>)}
  </nav>
}
