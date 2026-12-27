// Preloaded with --import into kit tests: any use of the network throws, and is noted in the file
// named by PLAYKILN_NET_ATTEMPTS so that a swallowed error still shows.
import dns from 'node:dns';
import { appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';

const blocked = (what) => () => {
  if (process.env.PLAYKILN_NET_ATTEMPTS) appendFileSync(process.env.PLAYKILN_NET_ATTEMPTS, `${what}\n`);
  throw new Error(`the network is blocked in tests: ${what}`);
};

net.connect = blocked('net.connect');
net.createConnection = blocked('net.createConnection');
net.Socket.prototype.connect = blocked('socket.connect');
dns.lookup = blocked('dns.lookup');
dns.resolve = blocked('dns.resolve');
dns.promises.lookup = blocked('dns.promises.lookup');
globalThis.fetch = blocked('fetch');
syncBuiltinESMExports();
