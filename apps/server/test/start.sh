#!/bin/sh
# Checks start.sh in a throwaway container, as root:
#   docker run --rm -v "$PWD/apps/server:/src:ro" node:22-slim sh /src/test/start.sh
# A data folder root made, with a database in use, must be readable and
# writable by the server, which must not be root or able to become it.
set -e
mkdir -p /data/orgs
# A link out of the folder must not hand over what it points to.
ln -s /etc/shadow /data/link
export NODE_NO_WARNINGS=1
node -e "
  const { DatabaseSync } = require('node:sqlite');
  for (const f of ['/data/mastra.db', '/data/orgs/one.db']) {
    const db = new DatabaseSync(f);
    db.exec('pragma journal_mode=wal; create table t (v); insert into t values (1)');
  }
  // Left as a killed server leaves it, with its -wal and -shm files.
  process.kill(process.pid, 'SIGKILL');
" || true
[ "$(stat -c %U /data/mastra.db)" = root ]
[ -e /data/mastra.db-wal ]

cat > /tmp/check.js <<'JS'
const assert = require('node:assert');
const { readFileSync, statSync, writeFileSync } = require('node:fs');
const { userInfo } = require('node:os');
const { DatabaseSync } = require('node:sqlite');
assert.equal(userInfo().username, 'node');
assert.equal(process.env.HOME, '/home/node');
const status = readFileSync('/proc/self/status', 'utf8');
assert.match(status, /^CapEff:\s+0+$/m);
assert.match(status, /^CapBnd:\s+0+$/m);
assert.match(status, /^NoNewPrivs:\s+1$/m);
for (const f of ['/data/mastra.db', '/data/orgs/one.db']) {
  const db = new DatabaseSync(f);
  db.exec('insert into t values (2)');
  assert.equal(db.prepare('select count(*) as n from t').get().n, 2);
  db.close();
}
writeFileSync('/data/orgs/two.db', '');
assert.throws(() => writeFileSync('/etc/passwd', ''), /EACCES/);
assert.equal(statSync('/etc/shadow').uid, 0);
assert.throws(() => readFileSync('/etc/shadow'), /EACCES/);
assert.deepEqual(process.argv.slice(2), ['a b']);
JS
sh /src/start.sh node /tmp/check.js "a b"
# A second start, with nothing left to hand over, and a start that is not root.
[ -z "$(find /data ! -user node)" ]
sh /src/start.sh node -e "require('node:fs').readFileSync('/data/orgs/two.db')"
setpriv --reuid=node --regid=node --init-groups sh /src/start.sh node -e "process.exit(process.getuid() === 1000 ? 0 : 1)"
echo "start.sh: ok"
