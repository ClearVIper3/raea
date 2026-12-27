import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react"
import { Maximize, Minus, Plus } from "lucide-react"
import { IconButton } from "./parts"

export type Hand = { show: (box: { x: number; y: number; w: number; h: number }) => void; fit: () => void; /** back to the whole, unless someone has moved it */ rest: () => void }
type Edges = { top: number; right: number; bottom: number; left: number }
const LOW = 0.2, HIGH = 1.6, held = (z: number) => Math.min(HIGH, Math.max(LOW, z))
/** A surface without edges: drag or scroll to move, pinch or ⌘-scroll to get closer. `far` says when there is only room for pictures and names. */
export function Canvas({ w, h, clear, hand, children, label }: { w: number; h: number; /** kept free for what floats on top */ clear: Edges; hand: Ref<Hand>; label: string; children: (far: boolean) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null), world = useRef<HTMLDivElement>(null), at = useRef({ x: 0, y: 0, z: 1 }), moved = useRef(false), fingers = useRef(new Map<number, { x: number; y: number }>()), drag = useRef({ on: false, far: 0 }), edges = useRef(clear), [far, setFar] = useState(false)
  edges.current = clear
  const put = (x: number, y: number, z: number, glide = false) => {
    const b = box.current!, r = b.getBoundingClientRect()
    /* some of it always stays in sight */
    at.current = { z, x: Math.min(r.width - 80, Math.max(80 - w * z, x)), y: Math.min(r.height - 80, Math.max(80 - h * z, y)) }
    const s = world.current!.style; s.transition = glide && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "transform .35s cubic-bezier(.22,1,.36,1)" : "none"; s.transform = `translate(${at.current.x}px,${at.current.y}px) scale(${z})`; s.setProperty("--z", String(z))
    b.style.backgroundSize = `${28 * z}px ${28 * z}px`; b.style.backgroundPosition = `${at.current.x}px ${at.current.y}px`; setFar(z < 0.68)
  }
  const fit = (glide = false) => { const r = box.current!.getBoundingClientRect(), e = edges.current, rw = r.width - e.left - e.right, rh = r.height - e.top - e.bottom, whole = Math.min(1, rw / w, rh / h), z = Math.max(rw < 700 ? 0.44 : LOW, whole); /* a phone starts at the top, close enough to read */ moved.current = false; put(e.left + (rw - w * z) / 2, e.top + Math.max(0, (rh - h * z) / 2), z, glide) }
  const zoom = (by: number, cx?: number, cy?: number, glide = false) => { const r = box.current!.getBoundingClientRect(), { x, y, z } = at.current, n = held(z * by), px = cx === undefined ? r.width / 2 : cx - r.left, py = cy === undefined ? r.height / 2 : cy - r.top; moved.current = true; put(px - (px - x) * n / z, py - (py - y) * n / z, n, glide) }
  const show: Hand["show"] = o => { const r = box.current!.getBoundingClientRect(), e = edges.current; if (!moved.current && r.width - e.left - e.right >= 700) return fit(true)
    moved.current = true; const { z } = at.current; let { x, y } = at.current; const l = x + o.x * z, t = y + o.y * z, R = r.width - e.right - 16, B = r.height - e.bottom - 16
    if (l + o.w * z > R) x -= l + o.w * z - R; if (x + o.x * z < e.left + 16) x = e.left + 16 - o.x * z; if (t + o.h * z > B) y -= t + o.h * z - B; if (y + o.y * z < e.top + 16) y = e.top + 16 - o.y * z; put(x, y, z, true) }
  useImperativeHandle(hand, () => ({ show, fit: () => fit(true), rest: () => { if (!moved.current && box.current!.clientWidth >= 700) fit(true) } }))
  useEffect(() => { if (!moved.current) fit(); const see = new ResizeObserver(() => { if (moved.current) put(at.current.x, at.current.y, at.current.z); else fit() }); see.observe(box.current!); return () => see.disconnect() }, [w, h])
  useEffect(() => { const b = box.current!, wheel = (e: WheelEvent) => { e.preventDefault(); if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * (e.ctrlKey && Math.abs(e.deltaY) < 40 ? 0.012 : 0.0022)), e.clientX, e.clientY); else { moved.current = true; put(at.current.x - e.deltaX, at.current.y - e.deltaY, at.current.z) } }; b.addEventListener("wheel", wheel, { passive: false }); return () => b.removeEventListener("wheel", wheel) }, [w, h])
  return <><div ref={box} role="group" aria-label={label} className="sea absolute inset-0 cursor-grab touch-none overflow-hidden outline-none select-none active:cursor-grabbing"
    onScroll={e => { e.currentTarget.scrollTop = 0; e.currentTarget.scrollLeft = 0 }}
    onPointerDown={e => { if (e.button) return; if (!fingers.current.size) drag.current = { on: false, far: 0 }; fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }}
    onPointerMove={e => { const f = fingers.current, was = f.get(e.pointerId); if (!was) return
      const dx = e.clientX - was.x, dy = e.clientY - was.y, other = [...f].find(([id]) => id !== e.pointerId)?.[1]; f.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag.current.far += Math.abs(dx) + Math.abs(dy)
      if (!drag.current.on) { if (drag.current.far < 5) return; drag.current.on = true; e.currentTarget.setPointerCapture(e.pointerId) }
      moved.current = true
      if (other) zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / (Math.hypot(was.x - other.x, was.y - other.y) || 1), (e.clientX + other.x) / 2, (e.clientY + other.y) / 2)
      put(at.current.x + dx / (other ? 2 : 1), at.current.y + dy / (other ? 2 : 1), at.current.z) }}
    onPointerUp={e => fingers.current.delete(e.pointerId)} onPointerCancel={e => fingers.current.delete(e.pointerId)} onPointerLeave={e => { if (!drag.current.on) fingers.current.delete(e.pointerId) }}
    onClickCapture={e => { if (drag.current.on) { e.stopPropagation(); e.preventDefault(); drag.current.on = false } }}>
    <div ref={world} className="absolute top-0 left-0 origin-top-left" style={{ width: w, height: h }}>{children(far)}</div></div>
    <div className="absolute bottom-6 left-6 z-10 flex rounded-xl bg-muted max-[1179px]:hidden"><IconButton name="Further away" side="top" onClick={() => zoom(1 / 1.3, undefined, undefined, true)}><Minus /></IconButton><IconButton name="See all of it" side="top" onClick={() => fit(true)}><Maximize /></IconButton><IconButton name="Closer" side="top" onClick={() => zoom(1.3, undefined, undefined, true)}><Plus /></IconButton></div></>
}
