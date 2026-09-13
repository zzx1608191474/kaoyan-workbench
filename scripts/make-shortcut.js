// 一次性完成：修复 .bat（CRLF 换行）+ 在桌面创建快捷方式
// 纯 Node，无第三方依赖；脚本内不含任何反斜杠字面量，避免转义歧义
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SEP = path.sep;                              // Windows 上为反斜杠
const CRLF = String.fromCharCode(13, 10);          // \r\n
const appDir = path.join(__dirname, '..');

// ---- 1. 修复启动脚本 .bat（Windows cmd 需要 CRLF 换行）----
const bat = [
  '@echo off',
  'chcp 65001 >nul',
  'cd /d "%~dp0"',
  'start "" "%~dp0node_modules' + SEP + 'electron' + SEP + 'dist' + SEP + 'electron.exe" "%~dp0"',
  ''
].join(CRLF);
fs.writeFileSync(path.join(appDir, '考研工作台.bat'), bat);
console.log('[1/2] 已修复 .bat（CRLF 换行）');

// ---- 2. 生成桌面快捷方式（PowerShell + WScript.Shell）----
const electron = path.join(appDir, 'node_modules', 'electron', 'dist', 'electron.exe');
const icon = path.join(appDir, 'assets', 'icon.ico');
const q = String.fromCharCode(39);                 // 单引号 '

const ps1 = [
  '$ws = New-Object -ComObject WScript.Shell',
  '$desktop = [Environment]::GetFolderPath("Desktop")',
  '$lnk = Join-Path $desktop "考研工作台.lnk"',
  '$sc = $ws.CreateShortcut($lnk)',
  '$sc.TargetPath = ' + q + electron + q,
  '$sc.Arguments = ' + q + '"' + appDir + '"' + q,
  '$sc.WorkingDirectory = ' + q + appDir + q,
  '$sc.IconLocation = ' + q + icon + q,
  '$sc.Description = ' + q + '考研工作台' + q,
  '$sc.Save()',
  'Write-Output ("DESKTOP_OK " + $lnk)'
].join(CRLF);

const ps1Path = path.join(appDir, 'data', '_mklnk.ps1');
fs.mkdirSync(path.dirname(ps1Path), { recursive: true });
fs.writeFileSync(ps1Path, String.fromCharCode(0xFEFF) + ps1, 'utf8');  // UTF-8 BOM，防中文乱码

try {
  const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ps1Path], { encoding: 'utf8' });
  console.log(out.trim());
} catch (e) {
  console.error('PowerShell 执行出错：', e.message);
} finally {
  try { fs.unlinkSync(ps1Path); } catch (e) {}
}
console.log('[2/2] 完成');
