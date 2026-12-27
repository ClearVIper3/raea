#!/bin/bash
# The library indexer's image onto Cloudflare, where each file's container starts from it (../library-box.ts):
#
#   indexer/push.sh NUMBER     this commit's image, built on that server (it has Docker and a line faster than a Mac's),
#                              named by the commit, and its name written into ../wrangler.jsonc
#
# Commit that line and merge it; then, on main: npx wrangler deploy -c sdk/cloud/deploy/host/wrangler.jsonc. A file being
# made keeps the container it has. Run it when what the Dockerfile copies has changed.
set -euo pipefail
cd "$(dirname "$0")"
n=${1:?a server number}
root=$(git rev-parse --show-toplevel)
account=$(sed -n 's/.*"account_id": "\([^"]*\)".*/\1/p' ../wrangler.jsonc)
wrangler() { CLOUDFLARE_ACCOUNT_ID=$account npx --yes wrangler@4.177.0 "$@"; }
from=(zoo/ids.tsv sdk/video/src/heard.ts apps/app/package.json apps/app/src/lib apps/app/host sdk/cloud/deploy/host)
[ -z "$(git -C "$root" status --porcelain -- "${from[@]}" ':!sdk/cloud/deploy/host/wrangler.jsonc')" ] || { echo "push: commit first: the image is named by its commit" >&2; exit 1; }
tag=registry.cloudflare.com/$account/raea-library:$(git rev-parse --short=10 HEAD)
on() { ../ssh.sh "$n" "$@"; }
dir=$(on 'mktemp -d /tmp/raea-library.XXXXXX')
trap 'on "rm -rf ${dir:?}"' EXIT
git -C "$root" archive HEAD "${from[@]}" | on "tar -x -C $dir"
on "docker build -q --provenance=false -t $tag -f $dir/sdk/cloud/deploy/host/indexer/Dockerfile $dir > /dev/null && docker run --rm --network none $tag python3 -B -c 'import box'"
# a password good for a quarter of an hour, never on a command line and gone with the folder
wrangler containers registries credentials registry.cloudflare.com --push --expiration-minutes 15 2> /dev/null | tail -1 \
  | on "export DOCKER_CONFIG=$dir/docker && docker login registry.cloudflare.com -u v1 --password-stdin > /dev/null 2>&1 && docker push -q $tag && docker rmi $tag > /dev/null"
sed -i.was "s|registry.cloudflare.com/$account/raea-library:[0-9a-z]*|$tag|" ../wrangler.jsonc && rm ../wrangler.jsonc.was
echo "push: ../wrangler.jsonc names $tag"
