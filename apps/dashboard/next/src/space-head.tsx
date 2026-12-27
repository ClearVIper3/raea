import type { Space } from "./live"
import { Logo } from "./parts"

/** The top of a client's space, or of the workspace. */
export const SpaceHead = ({ space }: { space: Space }) => <header className="flex min-h-[72px] shrink-0 items-center gap-3 px-6 max-md:px-4"><Logo src={space.logo} name={space.name} /><h1 className="min-w-0 truncate text-xl leading-6 font-semibold tracking-tight">{space.name}</h1></header>
