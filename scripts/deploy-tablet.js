// 一键更新安卓平板版：自动跑测试 → 自动走系统代理 → 提交并推送到 GitHub Pages
const fs = require('node:fs');
const { execFileSync, spawnSync } = require('node:child_process');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const PAGES_URL = 'https://zzx1608191474.github.io/kaoyan-workbench/';

function bumpSwCacheVersion() {
  const swPath = path.join(ROOT, 'sw.js');
  if (!fs.existsSync(swPath)) return;
  const content = fs.readFileSync(swPath, 'utf8');
  const nextVer = 'kaoyan-workbench-' + new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
  const updated = content.replace(/const CACHE_NAME = '[^']+';/, `const CACHE_NAME = '${nextVer}';`);
  if (updated !== content) {
    fs.writeFileSync(swPath, updated, 'utf8');
    console.log('已更新 Service Worker 缓存版本：' + nextVer);
  }
}

function run(cmd, args, opts = {}) {
  const actualCmd = process.platform === 'win32' && cmd === 'npm' ? 'cmd.exe' : cmd;
  const actualArgs = process.platform === 'win32' && cmd === 'npm' ? ['/c', 'npm', ...args] : args;
  const res = spawnSync(actualCmd, actualArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: false,
    ...opts
  });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} 失败（退出码 ${res.status}）`);
  }
}

function detectWindowsProxy() {
  if (process.platform !== 'win32') return '';
  try {
    const out = execFileSync('powershell', [
      '-NoProfile', '-Command',
      "$p = Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings' -ErrorAction SilentlyContinue; if ($p.ProxyEnable -eq 1 -and $p.ProxyServer) { $p.ProxyServer }"
    ], { encoding: 'utf8' }).trim();
    if (!out) return '';
    // 处理多协议格式如 "http=127.0.0.1:7897;https=127.0.0.1:7897"
    const m = out.match(/https=([^;]+)/i) || out.match(/http=([^;]+)/i);
    const addr = (m ? m[1] : out).trim();
    return /^https?:\/\//i.test(addr) ? addr : 'http://' + addr;
  } catch (_) {
    return '';
  }
}

function gitProxyArgs() {
  const proxy = detectWindowsProxy();
  if (!proxy) return [];
  console.log('检测到系统代理：' + proxy);
  return ['-c', `http.proxy=${proxy}`, '-c', `https.proxy=${proxy}`];
}

function nowStamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

try {
  console.log('=== 1/3 运行回归测试 ===');
  run('npm', ['test']);

  console.log('\n=== 2/3 检查并提交改动 ===');
  const status = execFileSync('git', ['status', '--short'], { cwd: ROOT, encoding: 'utf8' }).trim();
  if (status) {
    bumpSwCacheVersion();
    console.log(status);
    const customMsg = process.argv.slice(2).join(' ').trim();
    const msg = customMsg || `chore: update tablet (${nowStamp()})`;
    run('git', ['add', '-A']);
    // 安全兜底：确保 data/ 永远不会被提交
    const stagedData = execFileSync('git', ['diff', '--cached', '--name-only', '--', 'data/'], { cwd: ROOT, encoding: 'utf8' }).trim();
    if (stagedData) throw new Error('检测到 data/ 目录被暂存，已中止提交以保护本地数据！');
    run('git', ['commit', '-m', msg]);
  } else {
    console.log('没有未提交的新改动，直接检查推送。');
  }

  console.log('\n=== 3/3 推送到 GitHub Pages ===');
  const proxyArgs = gitProxyArgs();
  run('git', [...proxyArgs, 'push', 'origin', 'main']);

  console.log('\n✅ 推送成功！等约 1 分钟后刷新平板页面即可生效：');
  console.log(PAGES_URL);
} catch (err) {
  console.error('\n❌ 更新失败：' + (err && err.message || err));
  process.exit(1);
}
