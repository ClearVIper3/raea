import type { ReactNode } from "react"
import { ArrowLeft, Clapperboard, Folder, Grid3x3 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Goal } from "./goal"
import type { Aim } from "./kpis"
import type { Space } from "./live"
import { IconButton, Logo } from "./parts"

const TABS = [["c", "Projects", Clapperboard], ["learn", "Learning", Grid3x3], ["files", "Assets", Folder]] as const
export type Tab = (typeof TABS)[number][0]
/** The top of a page that is about one thing: the way back, its name, and what it can do. */
export const Top = ({ title, space, onBack, children }: { title: string; space?: Space; onBack?: () => void; children?: ReactNode }) => <header className="flex min-h-14 shrink-0 items-center gap-2 px-5 max-md:px-3">{onBack && <IconButton name="Back" onClick={onBack} className="-ml-2"><ArrowLeft /></IconButton>}{space && <Logo src={space.logo} name={space.name} className="size-6 rounded-md" />}<h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight">{title}</h1>{children}</header>
/** The top of a client's space, or of the workspace, the same on each of its pages: whose it is, where you are in it, and what that page can do. */
export const SpaceHead = ({ space, tab, onTab, onGoal, onAbout, children }: { space: Space; tab: Tab; onTab: (t: Tab) => void; /** a client's own goal; the workspace has none */ onGoal?: (a: Aim) => void; onAbout?: () => void; children?: ReactNode }) => <header className="grid min-h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-5 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:px-3 max-md:py-2">
  <div className="flex min-w-0 items-center gap-2.5"><Logo src={space.logo} name={space.name} className="size-8" /><div className="min-w-0"><h1 className="min-w-0 text-lg leading-5 font-semibold tracking-tight">{onAbout ? <button type="button" title={`About ${space.name}`} onClick={onAbout} className="block max-w-full truncate rounded-md text-left outline-none hover:underline decoration-1 underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50">{space.name}</button> : <span className="block truncate">{space.name}</span>}</h1>{onGoal && <Goal name={space.name} aim={space.goal} onSave={onGoal} />}</div></div>
  <nav aria-label={space.name} className="flex gap-0.5 rounded-lg bg-muted p-0.5 max-md:order-3 max-md:col-span-2">{TABS.filter(([id]) => id !== "files" || onGoal).map(([id, name, Icon]) => <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => onTab(id)} className={cn("flex h-7 items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 max-md:h-9 max-md:flex-1 max-md:px-2", tab === id ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground")}><Icon aria-hidden className="size-3.5 shrink-0" />{name}</button>)}</nav>
  <div className="flex min-w-0 items-center justify-end gap-2">{children}</div></header>
