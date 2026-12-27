import type { CSSProperties } from "react"
import { cn } from "@/lib/utils"
import "./pip.js"
import type { Face } from "./model"

declare module "react" { namespace JSX { interface IntrinsicElements { "pip-avatar": { state?: string; color?: string; paused?: boolean; style?: CSSProperties; "aria-hidden"?: boolean } } } }
/** An agent. It moves while it works and sits still once it is done. */
export const Cat = ({ color = "#85858f", live, state = live ? "working" : "idle", className }: { color?: string; live?: boolean; state?: string; className?: string }) => <span className={cn("relative block size-5 shrink-0", className)}><pip-avatar aria-hidden state={state} color={color} paused={!live} style={{ position: "absolute", inset: "-14%", width: "128%", display: "block" }} /></span>
const initials = (n: string) => n.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map(x => x[0]!.toUpperCase()).join("")
/** Whoever did it: a person's photo, or their initials until they have one. */
export const Pic = ({ f, className }: { f: Face; className?: string }) => f.pic ? <img src={f.pic} alt="" className={cn("size-5 shrink-0 rounded-full bg-white", className)} /> : <span aria-hidden className={cn("@container grid size-5 shrink-0 place-items-center rounded-full bg-neutral-600 font-semibold text-white", className)}><span className="text-[40cqw] leading-none">{initials(f.name)}</span></span>
