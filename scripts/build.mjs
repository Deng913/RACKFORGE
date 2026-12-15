import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, rmSync, readdirSync, statSync, copyFileSync } from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
mkdirSync('dist', { recursive: true });

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  minify: true,
  target: ['es2020'],
  outfile: 'dist/app.bundle.js',
  legalComments: 'none',
  logLevel: 'info'
});

/** 手动递归复制（部分 Windows 环境下 fs.cpSync 会异常退出） */
function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true });
  for (const name of readdirSync(src)) {
    const s = path.join(src, name);
    const d = path.join(dst, name);
    if (statSync(s).isDirectory()) copyDir(s, d);
    else copyFileSync(s, d);
  }
}

// 组装可静态托管的纯净发布目录 site/（仅 index.html + assets + dist）
rmSync('site', { recursive: true, force: true });
mkdirSync('site', { recursive: true });
copyFileSync('index.html', path.join('site', 'index.html'));
copyDir('assets', path.join('site', 'assets'));
copyDir('dist', path.join('site', 'dist'));
console.log('site/ ready: index.html + assets/ + dist/');
