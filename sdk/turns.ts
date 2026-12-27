// Heavy work waits its turn, over the whole computer: whoever starts it, only so many read or render at once. A turn is
// held by a process, so one that dies gives it back.
import { mkdirSync } from "node:fs";
import { cpus, homedir, totalmem } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** How much fits: reading a long 4K clip has taken 4.7 GB, and drawing keeps several cores busy. */
export const AT_ONCE =
  +(process.env.RAEA_AT_ONCE ?? 0) ||
  Math.max(1, Math.min(Math.floor(totalmem() / 8e9), Math.floor(cpus().length / 4)));
const alive = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch (e: any) {
    return e.code === "EPERM";
  }
};

/** Comes back when it's this process's turn, which it then has until it ends. */
export async function turn(waiting: (ahead: number) => void = () => {}) {
  const dir = process.env.RAEA_HOME ?? join(homedir(), ".raea");
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, "turns.db"), { timeout: 10000 });
  db.exec("CREATE TABLE IF NOT EXISTS turn (id INTEGER PRIMARY KEY AUTOINCREMENT, pid INTEGER)");
  const me = Number(
    db.prepare("INSERT INTO turn (pid) VALUES (?)").run(process.pid).lastInsertRowid,
  );
  for (let was = 0; ; ) {
    const before = db.prepare("SELECT id, pid FROM turn WHERE id < ?").all(me) as any[],
      gone = before.filter((t) => t.pid === process.pid || !alive(t.pid));
    for (const t of gone) db.prepare("DELETE FROM turn WHERE id = ?").run(t.id);
    const ahead = before.length - gone.length - AT_ONCE + 1;
    if (ahead <= 0) break;
    if (ahead !== was) waiting((was = ahead));
    await new Promise((r) => setTimeout(r, 250));
  }
  db.close();
}
