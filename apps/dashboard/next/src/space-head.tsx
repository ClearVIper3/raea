import { Folder, LayoutGrid, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { Space } from "./live"
import { Logo } from "./parts"

const TABS = [["c", "Projects", LayoutGrid], ["files", "Assets", Folder]] as const
export type Tab = (typeof TABS)[number][0]
/** The top of a client's space, or of the workspace: whose it is, what of theirs you are looking at, and one thing to start. */
export const SpaceHead = ({ space, tab, onTab, onNew }: { space: Space; tab: Tab; onTab: (t: Tab) => void; onNew?: () => void }) => <header className="grid min-h-[72px] shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-6 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:px-4 max-md:pt-3 max-md:pb-2">
  <div className="flex min-w-0 items-center gap-3"><Logo src={space.logo} name={space.name} /><h1 className="min-w-0 truncate text-xl leading-6 font-semibold tracking-tight">{space.name}</h1></div>
  <nav aria-label={space.name} className="flex gap-1 rounded-xl bg-muted p-1 max-md:order-last max-md:col-span-2">{TABS.map(([id, name, Icon]) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => onTab(id)} className={cn("flex h-9 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-[15px] font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50", tab === id ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}><Icon className="size-4" />{name}</button>)}</nav>
  <span className="justify-self-end">{onNew && <Button onClick={onNew}><Plus />New project</Button>}</span></header>
