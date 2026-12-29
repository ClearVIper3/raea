// What this computer keeps for raea and no file shows: the pass to somebody's account. A Mac has a keychain for it, Windows
// seals it to whoever is signed in, and a Linux has a keyring, or else a file only they can read. raea 1 kept it in the
// same places by the same names, so somebody who was signed in there is here too.
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "./path.ts";

const NAME = "device-token",
  { env, platform } = process,
  FILE = () =>
    platform === "win32"
      ? join(
          env.LOCALAPPDATA ?? join(homedir(), "AppData/Local"),
          `raea/secrets/${service()}/${NAME}.dpapi`,
        )
      : join(
          env.XDG_DATA_HOME ?? join(homedir(), ".local/share"),
          `raea/secrets/${service()}/${NAME}`,
        ),
  service = () => env.RAEA_KEYCHAIN ?? "raea";
/** Runs something with what it's told by hand, never on its line, where every other program could read it. */
async function run(line: string[], told = "") {
  const p = Bun.spawn(line, {
      stdin: new Blob([told]),
      stderr: "ignore",
      env: { ...env, RAEA_SECRET_FILE: FILE() },
      timeout: 15e3,
      windowsHide: true,
    }),
    said = await new Response(p.stdout).text();
  if (await p.exited) throw new Error("this computer wouldn't keep the sign-in: try again");
  return said.trim();
}
const shell = (does: string) => [
    "powershell.exe",
    "-NoProfile",
    "-NonInteractive",
    "-Command",
    does,
  ],
  at = () => ["service", service(), "account", NAME];

export async function read(): Promise<string | undefined> {
  const tried =
    platform === "darwin"
      ? run(["/usr/bin/security", "find-generic-password", "-s", service(), "-a", NAME, "-w"])
      : platform === "win32"
        ? existsSync(FILE()) &&
          run(
            shell(
              "$s = Get-Content -LiteralPath $env:RAEA_SECRET_FILE -Raw | ConvertTo-SecureString; [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))",
            ),
          )
        : (async () => run(["secret-tool", "lookup", ...at()]))().catch(() =>
            readFileSync(FILE(), "utf8").trim(),
          );
  return Promise.resolve(tried).then(
    (is) => is || undefined,
    () => undefined,
  );
}
export async function keep(is: string) {
  if (!/^[\w-]{16,255}$/.test(is)) throw new Error("that isn't a pass raea can keep");
  if (platform === "darwin")
    return void (await run(
      ["/usr/bin/security", "-i"],
      `add-generic-password -U -s ${service()} -a ${NAME} -w ${is}\n`,
    ));
  mkdirSync(dirname(FILE()), { recursive: true, mode: 0o700 });
  if (platform === "win32")
    return void (await run(
      shell(
        "[Console]::In.ReadToEnd().Trim() | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $env:RAEA_SECRET_FILE -NoNewline",
      ),
      is,
    ));
  try {
    await run(["secret-tool", "store", "--label", "raea", ...at()], is);
    rmSync(FILE(), { force: true });
  } catch {
    writeFileSync(FILE(), is, { mode: 0o600 });
    chmodSync(FILE(), 0o600);
  }
}
export async function drop() {
  if (platform === "darwin")
    await run(["/usr/bin/security", "delete-generic-password", "-s", service(), "-a", NAME]).catch(
      () => {},
    );
  else {
    if (platform === "linux")
      await (async () => run(["secret-tool", "clear", ...at()]))().catch(() => {});
    rmSync(FILE(), { force: true });
  }
}
