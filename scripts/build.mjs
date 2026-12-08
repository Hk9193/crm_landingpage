import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const assets = {
  '/assets/styles.css': ['text/css; charset=utf-8', 'dist/client/styles.css'],
  '/assets/app.js': ['text/javascript; charset=utf-8', 'src/app.js'],
  '/assets/logo.png': ['image/png', 'src/assets/logo.png'],
  '/assets/icon.png': ['image/png', 'src/assets/icon.png'],
  '/assets/about.webp': ['image/webp', 'src/assets/about.webp'],
  '/assets/demo-glass.webp': ['image/webp', 'src/assets/demo-glass.webp'],
  '/assets/inter.woff2': ['font/woff2', 'src/assets/inter.woff2'],
  '/assets/Inter-OFL.txt': ['text/plain; charset=utf-8', 'src/assets/Inter-OFL.txt'],
};

mkdirSync('dist/client', { recursive: true });
mkdirSync('dist/server', { recursive: true });
mkdirSync('dist/.openai', { recursive: true });
execFileSync(process.execPath, [
  require.resolve('@tailwindcss/cli/package.json').replace(/package\.json$/, 'dist/index.mjs'),
  '-i', 'src/styles.css', '-o', 'dist/client/styles.css', '--minify',
], { stdio: 'inherit' });

const output = Object.fromEntries(Object.entries(assets).map(([url, [type, path]]) => [
  url, [type, readFileSync(path).toString('base64')],
]));
const page = readFileSync('src/index.html', 'utf8').replace(/\/assets\/(styles\.css|app\.js)(?=")/g, (url) => {
  const revision = createHash('sha256').update(output[url][1]).digest('hex').slice(0, 12);
  return url + '?v=' + revision;
});
const constants = 'const pageSource = ' + JSON.stringify(page) + ';\nconst siteAssets = ' + JSON.stringify(output) + ';\n';
writeFileSync('dist/server/index.js', constants + readFileSync('src/worker.js', 'utf8'));
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
cpSync('drizzle', 'dist/.openai/drizzle', { recursive: true });
