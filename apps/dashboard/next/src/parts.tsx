import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react"
import { Gamepad2, Maximize2, Pause, PenLine, Play, Volume2, VolumeX, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { keepThumb, thumbable, thumbOf } from "/thumbs.js"
import { Pic } from "./cat"
import { clock, type Cut, type Face } from "./model"

/** another site's page in a tab of its own, which opens on the click, before its address comes back, or the browser would block it */
export const goTo = (address: Promise<string | undefined>, onWhy: (e: unknown) => void) => { const tab = window.open("about:blank", "_blank"); address.then(u => { if (u && tab) tab.location.href = u; else tab?.close() }, e => { tab?.close(); onWhy(e) }) }

/** A client's or a workspace's logo, always the same shape; its first letter until it has one. */
export const Logo = ({ src, name = "", className }: { src: string; name?: string; className?: string }) => {
  const [bad, setBad] = useState(""), look = cn("size-8 shrink-0 rounded-lg ring-1 ring-foreground/10", className)
  return src && bad !== src ? <img src={src} alt="" onError={() => setBad(src)} className={cn(look, "bg-white object-contain! object-center!")} /> : <span aria-hidden className={cn(look, "@container grid place-items-center bg-muted font-semibold text-muted-foreground")}><span className="text-[45cqw] leading-none">{name.trim()[0]?.toUpperCase()}</span></span>
}

/** A cut's picture where it is small. An image without a thumbnail yet is shown itself; a video draws its own and hands it back, so the next person has one. */
type Look = Pick<Cut, "src" | "type">
export const posterOf = (c: Look) => c.type === "image" || thumbable(c.src) ? thumbOf(c.src) : ""
export function Shot({ cut, className }: { cut: Look; className?: string }) {
  const [none, setNone] = useState(""), pic = posterOf(cut), look = cn("bg-muted", className)
  if (!cut.src || (cut.type === "playable" && (!pic || none === cut.src))) return <span className={cn(look, "grid place-items-center text-muted-foreground")}>{cut.type === "playable" && <Gamepad2 className="size-4" />}</span>
  if (pic && none !== cut.src) return <img key={pic} src={pic} alt="" loading="lazy" className={look} onError={() => setNone(cut.src)} />
  return cut.type === "image" ? <img src={cut.src} crossOrigin="anonymous" alt="" loading="lazy" className={look} onLoad={e => void keepThumb(e.currentTarget, cut.src)} />
    : <video src={`${cut.src}#t=1`} crossOrigin="anonymous" muted playsInline preload="metadata" className={look} onSeeked={e => void keepThumb(e.currentTarget, cut.src)} />
}

/** A name on hover, for a button that is only an icon. */
export const Tip = ({ name, side = "bottom", children }: { name: string; side?: "bottom" | "right" | "top"; children: ReactNode }) => <Tooltip><TooltipTrigger asChild>{children}</TooltipTrigger><TooltipContent side={side} sideOffset={8}>{name}</TooltipContent></Tooltip>
export const IconButton = ({ name, tip, side, children, ...p }: { name: string; tip?: boolean; side?: "bottom" | "right" | "top" } & React.ComponentProps<typeof Button>) => <Tip name={name} side={side}><Button size="icon" variant="ghost" aria-label={name} {...p}>{children}</Button></Tip>

/** An x that takes something away for everyone: the first press asks, the second does it, and looking away lets it go. */
export function Off({ name, does, className, onDo }: { name: string; /** the word on the second press */ does: string; className?: string; onDo: () => void }) {
  const [sure, setSure] = useState(false)
  return sure ? <Button autoFocus size="sm" variant="destructive" aria-label={name} onBlur={() => setSure(false)} onKeyDown={e => e.key === "Escape" && setSure(false)} onClick={() => { setSure(false); onDo() }}>{does}</Button> : <IconButton name={name} side="top" className={className} onClick={() => setSure(true)}><X /></IconButton>
}

export type PlayerHandle = { now: () => number; seek: (s: number) => void; toggle: () => void; pause: () => void }
export type Part = { from: number; to: number }
/** The one player. It keeps playing, or stays paused, as you move from cut to cut. */
export function Player({ cut, marks, ref, onOpen, onMark, part, onPart, children }: { cut: Cut; marks: { id: string; secs: number; to?: number; by: Face }[]; ref: Ref<PlayerHandle>; onOpen: () => void; onMark: (id: string) => void; /** the stretch being marked; null when only watching */ part: Part | null; onPart: (p: Part | null) => void; /** what it is drawn over, once its shape is known */ children?: (shape: number) => ReactNode }) {
  const v = useRef<HTMLVideoElement>(null), want = useRef(false), [on, setOn] = useState(false), [at, setAt] = useState(0), [length, setLength] = useState(0), [muted, setMuted] = useState(false), [failed, setFailed] = useState(false), [shape, setShape] = useState(9 / 16), [begun, setBegun] = useState(false), film = cut.type === "video", still = useRef<HTMLDivElement>(null)
  const play = () => v.current!.play().catch(() => { }), toggle = () => { const e = v.current; if (!e) return; want.current = e.paused; if (e.paused) play(); else e.pause() }
  const seek = (s: number) => { const e = v.current; if (!e) return; e.currentTime = Math.max(0, Math.min(s, e.duration || s)); setAt(e.currentTime) }
  useImperativeHandle(ref, () => ({ now: () => v.current?.currentTime ?? 0, seek, toggle, pause: () => { want.current = false; v.current?.pause() } }))
  useEffect(() => { setAt(0); setLength(0); setFailed(false); setBegun(false) }, [cut.id, cut.src])
  useEffect(() => { let id = 0; const tick = () => { if (v.current && !v.current.paused) setAt(v.current.currentTime); id = requestAnimationFrame(tick) }; tick(); return () => cancelAnimationFrame(id) }, [])
  const pct = (s: number) => `${length ? Math.min(1, s / length) * 100 : 0}%`, start = useRef(0)
  const drag = (e: React.PointerEvent, first = false) => { if (!part || (!first && !e.currentTarget.hasPointerCapture(e.pointerId))) return; const r = e.currentTarget.getBoundingClientRect(), s = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * length; if (first) { e.currentTarget.setPointerCapture(e.pointerId); start.current = s } seek(s); onPart({ from: Math.min(start.current, s), to: Math.max(start.current, s) }) }
  return <div className="@container flex size-full min-h-0 flex-col items-center gap-2">
    <div className="@container-size grid min-h-0 w-full flex-1 place-items-center">
      <div ref={still} className="relative overflow-hidden rounded-2xl bg-black" style={{ aspectRatio: shape, height: `min(100cqh, calc(100cqw / ${shape}))` }}>
        {film ? <video key={cut.src} ref={v} src={cut.src} poster={posterOf(cut) || undefined} muted={muted} loop playsInline preload="auto" autoPlay={want.current} className="size-full object-contain!" onPlay={() => setOn(true)} onPause={() => setOn(false)} onError={() => setFailed(true)} onLoadedMetadata={e => { const x = e.currentTarget; setLength(x.duration); if (x.videoWidth) setShape(x.videoWidth / x.videoHeight) }} />
          : cut.type === "image" ? <img key={cut.src} src={cut.src} alt={cut.name} className="size-full object-contain!" onError={() => setFailed(true)} onLoad={e => setShape(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} />
          /* somebody else's page: it runs shut off from this one, and only once it is started */
          : begun ? <iframe key={cut.src} src={cut.src} title={cut.name} sandbox="allow-scripts allow-pointer-lock" allow="autoplay" className="size-full border-0 bg-white" /> : <><Shot cut={cut} className="absolute inset-0 size-full [&_svg]:hidden" /><button type="button" onClick={() => setBegun(true)} className="absolute inset-0 grid place-items-center outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-white/70"><span className="flex h-9 items-center gap-2 rounded-full bg-black/70 px-5 text-base font-semibold text-white"><Play className="size-4 fill-current" />Start</span></button></>}
        {!part && film && <button type="button" aria-label={on ? "Pause" : "Play"} className="group absolute inset-0 grid place-items-center rounded-2xl outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-white/70" onClick={toggle} onDoubleClick={onOpen}>
          <span className={cn("grid size-12 place-items-center rounded-full bg-black/60 text-white transition-opacity", on && "opacity-0 group-hover:opacity-100")}>{on ? <Pause className="size-5 fill-current" /> : <Play className="size-5 translate-x-0.5 fill-current" />}</span>
        </button>}
        {failed && <p className="absolute inset-x-4 bottom-4 rounded-lg bg-black/70 p-2.5 text-center text-sm text-white">This didn’t load. Try again in a moment.</p>}
        {children?.(shape)}
      </div>
    </div>
    <div className={cn("flex h-8 w-full max-w-xl shrink-0 items-center gap-2", !film && "justify-center", cut.type === "playable" && "hidden")}>
      {film && <>
      <span className="w-10 text-right text-sm text-muted-foreground tabular-nums">{clock(at)}</span>
      <div className="relative mx-2 flex h-8 min-w-0 flex-1 items-center">
        <span className="absolute inset-x-0 h-1.5 overflow-hidden rounded-full bg-foreground/15"><span className="block h-full bg-foreground" style={{ width: `${length ? at / length * 100 : 0}%` }} /></span>
        {marks.filter(m => m.to).map(m => <span key={m.id} className="absolute h-1.5 bg-(--go)" style={{ left: pct(m.secs), width: `calc(${pct(m.to!)} - ${pct(m.secs)})` }} />)}
        {part ? <span role="presentation" title="Drag to cover a stretch" className="absolute inset-0 z-1 cursor-ew-resize touch-none" onPointerDown={e => drag(e, true)} onPointerMove={e => drag(e)}><span className="absolute inset-y-2 min-w-1 rounded-sm bg-(--mark)" style={{ left: pct(part.from), width: `calc(${pct(part.to)} - ${pct(part.from)})` }} /></span> : <input type="range" aria-label="Position" min={0} max={length || 1} step={0.01} value={at} onChange={e => seek(+e.target.value)} className="peer absolute inset-0 w-full cursor-pointer opacity-0" />}
        {!part && <span className="pointer-events-none absolute size-4 -translate-x-1/2 rounded-full bg-foreground ring-2 ring-background peer-focus-visible:ring-4 peer-focus-visible:ring-ring" style={{ left: `${length ? at / length * 100 : 0}%` }} />}
        {!part && length > 0 && marks.map(m => <button key={m.id} type="button" data-note={m.id} aria-label={`Comment at ${clock(m.secs)}`} onClick={() => { want.current = false; v.current!.pause(); seek(m.secs); onMark(m.id) }} className="absolute top-0 -translate-x-1/2" style={{ left: `${Math.min(1, m.secs / length) * 100}%` }}><Pic f={m.by} className="size-4 ring-2 ring-background" /></button>)}
      </div>
      <span className="w-8 text-sm text-muted-foreground tabular-nums @max-[340px]:hidden">{clock(length)}</span></>}
      <IconButton name={part ? "Stop marking" : film ? "Mark up the video" : "Mark up the picture"} side="top" variant={part ? "default" : "ghost"} aria-pressed={!!part} onClick={() => { if (part) return onPart(null); want.current = false; v.current?.pause(); start.current = at; onPart({ from: at, to: at }) }}><PenLine /></IconButton>
      {film && <IconButton name={muted ? "Sound on" : "Sound off"} side="top" onClick={() => setMuted(!muted)}>{muted ? <VolumeX /> : <Volume2 />}</IconButton>}
      <IconButton name="Full screen" side="top" className="@max-[340px]:hidden" onClick={() => void still.current?.requestFullscreen?.().catch(() => { })}><Maximize2 /></IconButton>
    </div>
  </div>
}
