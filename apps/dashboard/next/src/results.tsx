import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { Admin } from "./admin"
import { Goal } from "./goal"
import { KPIS, kpiOf, type Aim } from "./kpis"
import { resultsOf, worth, type ResultsJson, type Source, type Spot } from "./learn"
import { Matrix } from "./learning"
import type { Live } from "./live"
import type { View } from "./model"
import { goTo, Off } from "./parts"

export type Money = (s: string) => string
const day = (t: number) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" })
const Center = ({ says, children }: { says: string; children?: React.ReactNode }) => <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 pb-24 text-center"><p className="text-lg text-pretty text-muted-foreground">{says}</p>{children}</div>
/** How the videos did as ads, against the client's goal: read each day from the one ad account a person says is theirs. */
export function Results({ client, name, made, goal, onGoal, act, onOpen }: { client: string; name: string; made: Source; goal?: Aim; onGoal: (a: Aim | null) => void; act: Pick<Live, "results" | "ads"> & Pick<Admin, "connect">; onOpen: (project: string) => void }) {
  const [j, setJ] = useState<ResultsJson>(), [why, setWhy] = useState(""), [busy, setBusy] = useState(false), [by, setBy] = useState<string>(), [view, setView] = useState<View>(), [at, setAt] = useState<Spot>({})
  const does = (go: Promise<ResultsJson>) => { setWhy(""); setBusy(true); go.then(setJ, e => setWhy(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false)) }, load = () => does(act.results(client))
  useEffect(load, [client])
  /* back from Meta's own page: read again */
  useEffect(() => { if (j?.connected !== false) return; addEventListener("focus", load); return () => removeEventListener("focus", load) }, [j?.connected])
  const source = useMemo(() => j && resultsOf(made, j), [j, made]), had = source ? KPIS.filter(k => worth(source.things, k)) : [], own = goal && kpiOf(goal.kpi), list = own && source && worth(source.things, own) && !had.includes(own) ? [own, ...had] : had
  const kpi = list.find(k => k.id === by) ?? list.find(k => k.id === own?.id) ?? list[0] ?? KPIS[0] /* a measure is only offered once the ad account has counted it */
  if (!j) return why ? <Center says={why}><Button onClick={load}>Try again</Button></Center> : <div aria-busy className="grid flex-1 content-start gap-1.5">{Array.from({ length: 5 }, (_, i) => <span key={i} className="starting h-12 rounded-lg bg-muted" />)}</div>
  const connect = () => goTo(act.connect("metaads"), e => setWhy(e instanceof Error ? e.message : String(e))), wrong = why || j.error, sad = wrong && <p role="alert" className="text-sm text-(--bad-ink)">{wrong}</p>
  if (!j.connected && !j.account) return <Center says="See which videos sold, straight from the ad account."><Button onClick={connect}>Connect Meta Ads</Button>{sad}</Center>
  if (!j.account) return j.accounts.length ? <Center says={`Which ad account is ${name}’s?`}><ul className="flex w-full flex-col gap-1.5">{j.accounts.map(a => <li key={a.id}><Button variant="secondary" disabled={busy} className="h-10 w-full justify-between" onClick={() => does(act.ads(client, a.id))}><span className="truncate">{a.name}</span><span className="text-xs text-muted-foreground">{a.id.replace("act_", "")}</span></Button></li>)}</ul>{sad}</Center> : <Center says="Meta Ads is connected, but that sign-in has no ad accounts.">{sad}</Center>
  const sym = (0).toLocaleString("en", { style: "currency", currency: j.account.currency, maximumFractionDigits: 0 }).replace("0", ""), money: Money = s => s.replace("$", sym)
  const from = <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">{list.length > 0 && <Select value={kpi.id} onValueChange={setBy}><SelectTrigger aria-label="Compare by" className="h-9! border-transparent bg-muted text-foreground dark:bg-muted"><SelectValue>{kpi.name}</SelectValue></SelectTrigger><SelectContent>{list.map(k => <SelectItem key={k.id} value={k.id}>{k.name}</SelectItem>)}</SelectContent></Select>}{list.length > 0 && <Goal kpi={kpi} aim={goal} sign={sym} onSave={onGoal} />}<span className="ml-auto truncate">{j.account.name}{j.read_at && `, ${day(j.read_at)}`}</span><Off name="Stop reading this ad account" does="Stop" onDo={() => does(act.ads(client, null))} />{!j.connected && <Button size="sm" onClick={connect}>Connect again</Button>}</div>
  const lost = j.others.length > 0 && <details className="text-sm text-muted-foreground"><summary className="cursor-pointer rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50">{j.others.length === 1 ? "One ad isn’t" : `${j.others.length.toLocaleString("en")} ads aren’t`} matched to a video</summary><p className="mt-2 text-pretty">Put the video’s file name in the ad’s name, and it counts from the next day.</p><ul className="mt-2 flex flex-col gap-1">{j.others.slice(0, 50).map(o => <li key={o.id} className="flex justify-between gap-3"><span className="min-w-0 truncate" title={o.name}>{o.name}</span><span className="tabular-nums">{sym}{Math.round(o.spend).toLocaleString("en")}</span></li>)}</ul></details>
  return <>{from}{sad}{source!.things.length ? <Matrix source={source!} mine view={view ?? source!.view} onView={v => { setView(v); setAt({}) }} at={at} setAt={setAt} onOpen={onOpen} by={{ kpi, goal: goal?.kpi === kpi.id ? goal.at : undefined, money }} foot={lost} />
    : <Center says={j.others.length ? "None of these ads are named after a video." : "None of the finished videos have run as ads yet."}><div className="w-full text-left">{lost}</div></Center>}</>
}
