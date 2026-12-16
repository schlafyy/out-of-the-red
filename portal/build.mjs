// node portal/build.mjs : the web-portal copies of the game, in dist/ (not committed).
//   dist/crazygames/  + .zip  for CrazyGames: their SDK, cloud save, optional ads.
//   dist/plain/       + .zip  for sites without an SDK (itch.io and the like): no ads, a local save.
// Both leave out what only the phone app needs (offline copy, home-screen manifest, self-update).
import { mkdirSync, rmSync, readFileSync, writeFileSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SDK = '<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>';
const files = ['style.css', 'game.js', 'town.js', 'app.js', 'icon.svg', ...readdirSync(join(root, 'fonts')).map((f) => 'fonts/' + f)];

function page(withSdk) {
  let html = readFileSync(join(root, 'index.html'), 'utf8');
  const cut = (re) => { if (!re.test(html)) throw new Error('index.html changed: ' + re); html = html.replace(re, ''); };
  cut(/<link rel="manifest"[^>]*>\n/);
  cut(/<link rel="apple-touch-icon"[^>]*>\n/);
  cut(/<meta name="apple-mobile-web-app-[^>]*>\n/g);
  cut(/<script src="game\.js"><\/script>\n<script src="town\.js"><\/script>\n<script src="app\.js"><\/script>\n/);
  html = html.replace('</head>', (withSdk ? SDK + '\n' : '') + '</head>').replace('</body>', '<script src="crazygames.js"></script>\n</body>');
  return html;
}

// Windows' own tar writes zip files; the one in Git Bash does not.
const tar = 'C:\\Windows\\System32\\tar.exe';
for (const [name, withSdk] of [['crazygames', true], ['plain', false]]) {
  const out = join(root, 'dist', name);
  if (existsSync(out)) for (const f of readdirSync(out)) rmSync(join(out, f), { recursive: true, force: true }); // empty it, keep the folder (a server may be running in it)
  mkdirSync(join(out, 'fonts'), { recursive: true });
  for (const f of files) copyFileSync(join(root, f), join(out, f));
  copyFileSync(join(root, 'portal', 'crazygames.js'), join(out, 'crazygames.js'));
  writeFileSync(join(out, 'index.html'), page(withSdk));
  const zip = join(root, 'dist', `out-of-the-red-${name}.zip`);
  rmSync(zip, { force: true });
  if (existsSync(tar)) execFileSync(tar, ['-a', '-c', '-f', zip, '-C', out, 'index.html', 'crazygames.js', ...files]);
  console.log(name, existsSync(zip) ? zip : out + ' (no zip: Windows tar not found)');
}
