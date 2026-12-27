import { useEffect, useRef, useState, type ReactNode } from "react"
import { ContextMenu, ContextMenuCheckboxItem, ContextMenuContent, ContextMenuItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuShortcut, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuTrigger } from "@/components/ui/context-menu"
import type { Gate } from "./allowed"
import type { Address } from "./model"

/** What a menu says when it's done, and how to take it back */
export type Said = { says: string; undo?: () => void }
export type Item = { name: string; icon?: ReactNode; run?: () => Said | void; /** a key, or what it is now */ hint?: string; /** grayed, with what it waits for */ gate?: Gate; danger?: boolean; /** a thing that is on or off */ on?: boolean; more?: Item[] }
export type MenuOf = { name?: ReactNode; groups: (Item | false | undefined)[][] }
type Aim = { cut?: string; on?: Address; note?: string; video?: boolean; bar?: boolean }

const One = ({ i, say }: { i: Item; say: (s: Said | void) => void }) => i.more ? <ContextMenuSub><ContextMenuSubTrigger className="min-h-10 gap-2.5">{i.icon}{i.name}</ContextMenuSubTrigger><ContextMenuSubContent className="min-w-44 rounded-xl p-1.5">{i.more.map(x => <One key={x.name} i={x} say={say} />)}</ContextMenuSubContent></ContextMenuSub>
  : i.on !== undefined ? <ContextMenuCheckboxItem checked={i.on} className="min-h-10" onSelect={e => { e.preventDefault(); say(i.run?.()) }}>{i.name}</ContextMenuCheckboxItem>
  : <ContextMenuItem variant={i.danger ? "destructive" : "default"} disabled={typeof i.gate === "object"} onSelect={() => say(i.run?.())}>{i.icon}<span className="min-w-0"><span className="block truncate">{i.name}</span>{typeof i.gate === "object" && <span className="block text-xs">{i.gate.waits}</span>}</span>{i.hint && <ContextMenuShortcut className="shrink-0 pl-4 tracking-normal">{i.hint}</ContextMenuShortcut>}</ContextMenuItem>
/** The same menu everywhere: what it is about on top, then its groups, with nothing that can't be done. */
export function MenuBody({ m, say = () => { } }: { m: MenuOf; say?: (s: Said | void) => void }) {
  const l = m.groups.map(g => g.filter((i): i is Item => !!i && i.gate !== false && (!i.more || i.more.length > 0))).filter(g => g.length)
  return <ContextMenuContent collisionPadding={12} className="w-60 rounded-xl p-1.5" onCloseAutoFocus={e => e.preventDefault()}>{m.name && <ContextMenuLabel className="truncate px-2 pt-1 pb-1.5">{m.name}</ContextMenuLabel>}{l.map((g, n) => <div key={n} role="group">{n > 0 && <ContextMenuSeparator />}{g.map(i => <One key={i.name} i={i} say={say} />)}</div>)}</ContextMenuContent>
}

/** One right-click for a whole page. What was pressed says what it is, with data-cut, data-on, data-note, data-video or data-bar; anything else is the page. A text box keeps the browser's own. */
export function RightClick({ stamp, onAim, menu, className, children }: { /** what undo would put back; once it changes again there is nothing safe to undo */ stamp?: unknown; onAim: (a: Aim) => void; menu: (a: Aim) => MenuOf; className?: string; children: ReactNode }) {
  const [aim, setAim] = useState<Aim>({}), [said, setSaid] = useState<Said>(), gone = useRef(0), fresh = useRef(false)
  useEffect(() => { if (fresh.current) fresh.current = false; else setSaid(s => s?.undo ? undefined : s) }, [stamp])
  const say = (s: Said | void) => { if (!s) return; clearTimeout(gone.current); fresh.current = !!s.undo; setSaid(s); gone.current = window.setTimeout(() => setSaid(undefined), s.undo ? 6000 : 2000) }
  /* what was pressed, or nothing when it has a menu of its own: a text box, or a popover opened from here */
  const what = (e: React.SyntheticEvent): Aim | undefined => {
    const t = e.target as HTMLElement; if (!e.currentTarget.contains(t) || t.closest("input:not([type=range]),textarea,[role=dialog]")) return
    const x = t.closest<HTMLElement>("[data-note],[data-cut],[data-on],[data-video],[data-bar]")?.dataset ?? {}
    return x.note ? { note: x.note } : x.cut ? { cut: x.cut } : x.on ? { on: JSON.parse(x.on) } : { video: x.video !== undefined, bar: x.bar !== undefined }
  }
  /* a finger held down opens it without a right-click, so what it is on is kept from the start of the press */
  const held = useRef<Aim>(undefined), take = (a: Aim) => { held.current = undefined; setAim(a); onAim(a) }
  const press = (e: React.PointerEvent) => { if (e.pointerType === "mouse") return; held.current = what(e); if (!held.current) e.defaultPrevented = true }
  const click = (e: React.MouseEvent) => { const a = what(e); if (a) take(a); else e.stopPropagation() }
  return <ContextMenu onOpenChange={o => { if (o && held.current) take(held.current) }}><ContextMenuTrigger asChild className="select-auto" onPointerDown={press}><div className={className} onContextMenuCapture={click}>{children}
    {said && <div role="status" className="fixed bottom-24 left-1/2 z-50 flex h-11 -translate-x-1/2 items-center gap-4 rounded-full bg-foreground px-5 text-sm font-medium text-background max-lg:bottom-48">{said.says}{said.undo && <button type="button" className="-mr-2 rounded-full px-2 py-1 font-semibold underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-background/50" onClick={() => { said.undo!(); setSaid(undefined) }}>Undo</button>}</div>}</div></ContextMenuTrigger><MenuBody m={menu(aim)} say={say} /></ContextMenu>
}
