#!/bin/sh
# The container's entrypoint. Starts as root only to give the data folder to
# the limited user `node`, then runs the server as that user for good. The
# folder is a volume, which may hold files an earlier version wrote as root.
set -e
if [ "$(id -u)" = 0 ]; then
  find /data ! -user node -exec chown -h node:node {} +
  export HOME=/home/node
  exec setpriv --reuid=node --regid=node --init-groups --inh-caps=-all --bounding-set=-all --no-new-privs "$@"
fi
exec "$@"
