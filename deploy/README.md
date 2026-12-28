# A server of your own

`deploy/install.sh`, as root, on Ubuntu 24.04 with an Intel chip. Fill in `/etc/raea/env`, then run it again. The same
command brings a newer raea. To go back, move `/opt/raea.NUMBER` to `/opt/raea` and restart.

- **The way in** is a Cloudflare tunnel to `unix:/run/raea/raea.sock`, run by `raea-way` once its `TUNNEL_TOKEN` is in
  `/etc/raea/tunnel.env` and `cloudflared` is installed. No port is open.
- **A workspace** is a folder in `/var/lib/raea/workspaces` with a `workspace.md`. Somebody in `RAEA_STAFF` makes one from the menu.
- **People** are pages in a workspace's `people` folder: `email: ann@oak.com`, and `role: admin` if they run it.
- **A phone** for filming apps from Google Play: `deploy/phone.sh NAME`, for a workspace. Its owner signs it in, in Settings.
- **If the server is lost**, `raea restore /var/lib/raea/workspaces` on another one has everything back but the agents'
  sign-ins, which are never copied. `--at` gives any time in the last month.
