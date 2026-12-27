import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Space } from "./live"
import { Logo } from "./parts"

/** The top of a client's space, or of the workspace. */
export const SpaceHead = ({ space, onNew }: { space: Space; onNew?: () => void }) => <header className="flex min-h-[72px] shrink-0 items-center gap-3 px-6 max-md:px-4"><Logo src={space.logo} name={space.name} /><h1 className="min-w-0 truncate text-xl leading-6 font-semibold tracking-tight">{space.name}</h1>{onNew && <Button className="ml-auto" onClick={onNew}><Plus />New project</Button>}</header>
