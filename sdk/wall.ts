// What holds a program in, on Linux: it sees the folders it's given and nothing else of the computer, since the rest isn't
// there to see. Bubblewrap does it, with no more rights than anyone has. On a Mac there's no wall: raea there is for
// whoever's computer it is.
import { existsSync, realpathSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const bwrap = process.platform === "linux" ? Bun.which("bwrap") : null,
  /** raea itself */
  program = dirname(fileURLToPath(new URL(".", import.meta.url)));
export type Held = {
  /** folders it may change */
  change: string[];
  /** folders it may read */
  see?: string[];
  /** whether it can reach the internet */
  net?: boolean;
};
/** A command, behind a wall. */
export function walled(line: string[], { change, see = [], net = false }: Held): string[] {
  if (!bwrap) return line;
  const only = (how: string, l: string[]) => l.filter(existsSync).flatMap((f) => [how, f, f]);
  return [
    bwrap,
    ..."--unshare-all --die-with-parent --new-session --proc /proc --dev /dev --tmpfs /tmp".split(
      " ",
    ),
    ...(net ? ["--share-net"] : []),
    ..."--symlink usr/lib /lib --symlink usr/lib64 /lib64 --symlink usr/bin /bin --symlink usr/sbin /sbin".split(
      " ",
    ),
    ...only("--ro-bind", [
      "/usr",
      "/sys",
      // names and settings that programs look for, and none of this computer's secrets
      ...["ld.so.cache", "passwd", "group", "hosts", "nsswitch.conf", "ssl", "ca-certificates"].map(
        (f) => `/etc/${f}`,
      ),
      ...["alternatives", "fonts", "vulkan", "localtime"].map((f) => `/etc/${f}`),
      program,
      realpathSync(process.execPath),
      ...see,
    ]),
    // it's often a link to somewhere that isn't here
    ...(net && existsSync("/etc/resolv.conf")
      ? ["--ro-bind", realpathSync("/etc/resolv.conf"), "/etc/resolv.conf"]
      : []),
    ...(existsSync("/dev/dri") ? ["--dev-bind", "/dev/dri", "/dev/dri"] : []),
    ...only("--bind", change),
    "--",
    ...line,
  ];
}
