import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { networkInterfaces } from 'node:os';
import { Readable } from 'node:stream';
import { parseArgs } from 'node:util';
import { localDatabase } from './local-db.mjs';

execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
const { default: worker } = await import('../dist/server/index.js');
const db = localDatabase();
const { values } = parseArgs({ options: { port: { type: 'string' }, host: { type: 'string' } }, strict: false });
const port = Number(values.port || process.env.PORT || 5173);
const host = values.host || '0.0.0.0';

const networkUrls = Object.values(networkInterfaces())
  .flatMap((interfaces) => interfaces || [])
  .filter(({ family, internal }) => !internal && (family === 'IPv4' || family === 4))
  .map(({ address }) => `http://${address}:${port}`);

createServer(async (req, res) => {
  try {
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(new URL(req.url, 'http://' + req.headers.host), {
      method: req.method,
      headers: req.headers,
      ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
    });
    const response = await worker.fetch(request, { DB: db });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Preview error');
  }
}).listen(port, host, () => {
  console.log(`Pipelix preview http://localhost:${port}`);
  if (networkUrls.length > 0) {
    console.log('LAN access:');
    networkUrls.forEach((url) => console.log(`  ${url}`));
  }
});
