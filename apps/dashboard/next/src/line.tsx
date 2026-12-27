import { ChevronDown } from "lucide-react"
import { cn } from "@/lib/utils"

/** One line of a list. It says how things stand in a sentence, and opens in place to be changed. */
export const Line = ({ face, name, says, open, onOpen, children }: { face: React.ReactNode; name: string; says: string; open: boolean; onOpen: () => void; children: React.ReactNode }) => <li className={cn("rounded-xl transition-colors", open && "bg-muted/60")}>
  <button type="button" aria-expanded={open} onClick={onOpen} className="flex min-h-13 w-full items-center gap-3 rounded-xl px-3 py-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted">{face}</span><span className="min-w-0 flex-1"><b className="block font-medium">{name}</b>{!open && <span className="line-clamp-2 text-sm text-muted-foreground">{says}</span>}</span><ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} /></button>
  {open && <div className="flex flex-col gap-4 pt-1 pr-3 pb-4 pl-14 max-sm:pl-3">{children}</div>}</li>
export const Part = ({ name, children }: { name: string; children: React.ReactNode }) => <div className="flex flex-col gap-1.5"><span className="text-xs font-medium text-muted-foreground">{name}</span>{children}</div>
export const field = "border-transparent bg-background dark:bg-background"
