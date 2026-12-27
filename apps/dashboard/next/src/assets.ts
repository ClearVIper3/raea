// A client's files as the page shows them, or the ones every client shares.
import type { Folder } from "./start"
export type FileKind = "video" | "image" | "audio" | "doc" | "link" | "deck"
export type FileJson = { id: string; library: string; folder: string | null; name: string; type: FileKind; src: string | null; thumb_src?: string | null; client: string | null; source?: string | null; ref?: string | null; file?: string | null; created_at: number }
export type FolderJson = { id: string; library: string; parent: string | null; name: string; source: string | null; files: number }
export type Listing = { folders: FolderJson[]; files: FileJson[]; /** there are more than one answer holds */ cut: boolean }
/** the most one answer holds (the server's catalog.ts) */
export const MOST = 500

/** the query that is one client's files and nobody else's; without a client, only what every client shares */
export const only = (client: string) => client ? `client=${encodeURIComponent(client)}&only=true` : "client=none"
/** the folders inside one, or the outermost. One whose parent isn't shown stands at the top, so no file is out of reach */
export const inside = (l: FolderJson[], at?: string) => l.filter(f => at ? f.parent === at : !f.parent || !l.some(p => p.id === f.parent)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
/** every file in a folder and under it */
export const held = (l: FolderJson[], f: FolderJson): number => l.filter(x => x.parent === f.id).reduce((n, x) => n + held(l, x), f.files)
/** the way down to a folder */
export const trail = (l: FolderJson[], at?: string): FolderJson[] => { const out: FolderJson[] = []; for (let f = l.find(x => x.id === at); f && !out.includes(f); f = l.find(x => x.id === f!.parent)) out.unshift(f); return out }
/** a synced file has only its page in the app it came from, until it is asked for */
export const away = (f: FileJson) => !!(f.source && f.ref && !f.file)

/** picked files as the footage a project is pointed at: these files, not the folders they are in. A project takes a few
 *  places, so files from many folders are named from their library */
export function footageOf(l: FileJson[]): Folder[] {
  const by = (key: (f: FileJson) => string | null) => { const m = new Map<string, Folder & { only: string[] }>(); for (const f of l) { const k = `${f.library} ${key(f)}`, x = m.get(k) ?? { library: f.library, folder: key(f), name: "", files: 0, only: [] }; x.only.push(f.id); x.files++; m.set(k, x) } return [...m.values()] }
  const places = by(f => f.folder), name = l.length === 1 ? l[0].name : `${l.length} files from Assets`
  return (places.length > 8 ? by(() => null) : places).map(x => ({ ...x, name }))
}
