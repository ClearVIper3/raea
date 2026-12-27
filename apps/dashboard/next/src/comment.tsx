import { useEffect, useRef, useState, type ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Pic } from "./cat"
import { Marks } from "./markup"
import { tone, type Cut, type Face, type Ink, type Project } from "./model"
import { posterOf } from "./parts"

/** What a comment points at: the frame it was left on, with what was drawn on it. */
export type At = { pic: string; src?: string; secs?: number; ink?: Ink[] }
export const at = (c: Cut, n: { secs?: number; ink?: Ink[] }): At => ({ pic: posterOf(c), src: c.type === "video" ? c.src : undefined, secs: n.secs, ink: n.ink })
function Still({ a, big }: { a: At; big?: boolean }) {
  const v = useRef<HTMLVideoElement>(null), [src, setSrc] = useState<string>(), [ready, setReady] = useState(false)
  useEffect(() => { setReady(false); setSrc(undefined); if (a.src && a.secs) setSrc(a.src) }, [a.src, a.secs])
  return <span className={cn("relative block shrink-0 overflow-hidden rounded-lg bg-muted", big ? "h-64 w-36 rounded-xl max-sm:h-48 max-sm:w-27" : "h-20 w-[45px]")}>{a.pic && <img src={a.pic} alt="" className="absolute inset-0 size-full object-cover" />}
    {src && <video ref={v} src={src} muted playsInline preload="auto" onLoadedMetadata={() => { v.current!.currentTime = a.secs! }} onSeeked={() => setReady(true)} className={cn("absolute inset-0 size-full object-cover", !ready && "opacity-0")} />}
    {a.ink && <Marks ink={a.ink} r={9 / 16} thin={!big} />}</span>
}

type Props = { who: Face; text: string; /** the frame, when it is about one */ still?: At; /** what it covers, when the frame doesn’t show it */ tags?: ReactNode; big?: boolean; faded?: boolean; lit?: boolean; onOpen?: () => void; /** how many more there are, and where they are */ more?: number; onMore?: () => void; /** a button of its own */ children?: ReactNode }
/** What somebody said. This is the only thing in raea with a speech bubble, and it looks the same wherever it is:
 *  the frame, the person on its corner, and their words coming out of them. */
export function Comment({ who, text, still, tags, big, faded, lit, onOpen, more = 0, onMore, children }: Props) {
  return <div data-comment className={cn("group/note flex max-w-full flex-col items-start gap-1", faded && "opacity-50")}>
    <div className="flex max-w-full items-end">
      {still && <Still a={still} big={big} />}<Pic f={who} className={cn("z-1 rounded-full ring-3 ring-(--under,var(--background))", big ? "size-10" : "size-7", still && (big ? "-ml-5 translate-y-1.5" : "-ml-3.5 translate-y-1"))} />
      <div className={cn("relative ml-2.5 min-w-0 rounded-2xl rounded-bl-none bg-bubble px-3.5 py-2 transition-colors", big ? "mb-3 px-5 py-4" : still ? "mb-1.5" : "", lit && "ring-2 ring-foreground/60", onOpen && "hover:bg-bubble-over")}>
        <svg aria-hidden viewBox="0 0 8 10" className="absolute bottom-0 -left-2 h-2.5 w-2 text-bubble transition-colors group-hover/note:group-has-[button.say]/note:text-bubble-over"><path fill="currentColor" d="M8 0v10H0C4 9 7 6 8 0Z" /></svg>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-5 text-muted-foreground"><b className="font-semibold text-foreground">{who.name}</b>{tags}</span>
        {onOpen ? <button type="button" onClick={onOpen} className="say block text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring"><Text big={big}>{text}</Text></button> : <Text big={big}>{text}</Text>}</div>
      {children && <span className="shrink-0 self-center">{children}</span>}</div>
    {more > 0 && <Button variant="ghost" size="sm" onClick={onMore} className={cn("text-muted-foreground", still ? "ml-[60px]" : "ml-7")}>{more} more comment{more > 1 ? "s" : ""}</Button>}</div>
}
/** Two at most, in the matrix's own colours. A plain one is a cut's number or all of them. */
export const Tags = ({ p, l }: { p: Project; l: { k: string; name: string }[] }) => <>{l.slice(0, 2).map(t => <span key={t.k + t.name} className={cn("inline-flex h-5 items-center rounded-md px-1.5 text-xs font-medium", t.k && p.axes[t.k] ? cn("tone", tone(p.axes, t.k)) : "bg-foreground/10 text-foreground/80")}>{t.name}</span>)}{l.length > 2 && <span className="text-xs" title={l.slice(2).map(t => t.name).join(", ")}>+{l.length - 2}</span>}</>
const Text = ({ big, children }: { big?: boolean; children: string }) => <span className={cn("block text-pretty break-words", big ? "text-xl leading-7 font-medium" : "text-[15px] leading-6")}>{children}</span>
