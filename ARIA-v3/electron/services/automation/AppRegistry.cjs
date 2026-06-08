'use strict';

const os = require('os');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const username = os.userInfo().username;
const APPDATA = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
const LOCALAPPDATA = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
const PROGRAMFILES = process.env.ProgramFiles || 'C:\\Program Files';
const PROGRAMFILES86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

const APP_MAP = {
  // Browsers
  'chrome': [
    path.join(PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(PROGRAMFILES86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ],
  'google chrome': [
    path.join(PROGRAMFILES, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(PROGRAMFILES86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
  ],
  'firefox': [
    path.join(PROGRAMFILES, 'Mozilla Firefox', 'firefox.exe'),
    path.join(PROGRAMFILES86, 'Mozilla Firefox', 'firefox.exe'),
  ],
  'edge': [
    path.join(PROGRAMFILES, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(PROGRAMFILES86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ],
  'brave': [
    path.join(LOCALAPPDATA, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
  ],

  // Communication
  'discord': [
    path.join(APPDATA, 'Discord', 'Discord.exe'),
  ],
  'whatsapp': [
    path.join(APPDATA, 'WhatsApp', 'WhatsApp.exe'),
    path.join(LOCALAPPDATA, 'WhatsApp', 'WhatsApp.exe'),
  ],
  'telegram': [
    path.join(APPDATA, 'Telegram Desktop', 'Telegram.exe'),
  ],
  'slack': [
    path.join(APPDATA, 'Slack', 'slack.exe'),
  ],
  'zoom': [
    path.join(APPDATA, 'Zoom', 'bin', 'Zoom.exe'),
  ],

  // Dev tools
  'vscode': [
    path.join(LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe'),
    path.join(PROGRAMFILES, 'Microsoft VS Code', 'Code.exe'),
  ],
  'vs code': [
    path.join(LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe'),
    path.join(PROGRAMFILES, 'Microsoft VS Code', 'Code.exe'),
  ],
  'visual studio code': [
    path.join(LOCALAPPDATA, 'Programs', 'Microsoft VS Code', 'Code.exe'),
  ],
  'windsurf': [
    path.join(LOCALAPPDATA, 'Programs', 'Windsurf', 'Windsurf.exe'),
  ],
  'cursor': [
    path.join(LOCALAPPDATA, 'Programs', 'cursor', 'Cursor.exe'),
  ],
  'git bash': [
    path.join(PROGRAMFILES, 'Git', 'git-bash.exe'),
  ],
  'powershell': ['powershell.exe'],
  'cmd': ['cmd.exe'],
  'command prompt': ['cmd.exe'],
  'terminal': ['wt.exe', 'cmd.exe'],
  'windows terminal': ['wt.exe'],

  // Media
  'spotify': [
    path.join(APPDATA, 'Spotify', 'Spotify.exe'),
  ],
  'vlc': [
    path.join(PROGRAMFILES, 'VideoLAN', 'VLC', 'vlc.exe'),
    path.join(PROGRAMFILES86, 'VideoLAN', 'VLC', 'vlc.exe'),
  ],

  // System
  'notepad': ['notepad.exe'],
  'calculator': ['calc.exe'],
  'calc': ['calc.exe'],
  'paint': ['mspaint.exe'],
  'mspaint': ['mspaint.exe'],
  'explorer': ['explorer.exe'],
  'file explorer': ['explorer.exe'],
  'task manager': ['taskmgr.exe'],
  'taskmgr': ['taskmgr.exe'],
  'control panel': ['control.exe'],
  'settings': ['ms-settings:'],
  'snipping tool': ['snippingtool.exe', 'SnippingTool.exe'],
  'wordpad': ['wordpad.exe'],
  'regedit': ['regedit.exe'],

  // Office
  'word': [
    path.join(PROGRAMFILES, 'Microsoft Office', 'root', 'Office16', 'WINWORD.EXE'),
    path.join(PROGRAMFILES86, 'Microsoft Office', 'root', 'Office16', 'WINWORD.EXE'),
    path.join(PROGRAMFILES, 'Microsoft Office 15', 'root', 'Office15', 'WINWORD.EXE'),
  ],
  'excel': [
    path.join(PROGRAMFILES, 'Microsoft Office', 'root', 'Office16', 'EXCEL.EXE'),
    path.join(PROGRAMFILES86, 'Microsoft Office', 'root', 'Office16', 'EXCEL.EXE'),
  ],
  'powerpoint': [
    path.join(PROGRAMFILES, 'Microsoft Office', 'root', 'Office16', 'POWERPNT.EXE'),
    path.join(PROGRAMFILES86, 'Microsoft Office', 'root', 'Office16', 'POWERPNT.EXE'),
  ],
  'outlook': [
    path.join(PROGRAMFILES, 'Microsoft Office', 'root', 'Office16', 'OUTLOOK.EXE'),
    path.join(PROGRAMFILES86, 'Microsoft Office', 'root', 'Office16', 'OUTLOOK.EXE'),
  ],

  // Other
  'obs': [
    path.join(PROGRAMFILES, 'obs-studio', 'bin', '64bit', 'obs64.exe'),
    path.join(PROGRAMFILES86, 'obs-studio', 'bin', '64bit', 'obs64.exe'),
  ],
  'steam': [
    path.join(PROGRAMFILES, 'Steam', 'steam.exe'),
    path.join(PROGRAMFILES86, 'Steam', 'steam.exe'),
  ],
  'postman': [
    path.join(LOCALAPPDATA, 'Postman', 'Postman.exe'),
  ],
};

/**
 * Resolve the first existing executable path for a given app name.
 * Returns null if not found.
 */
function resolve(appName) {
  const key = appName.toLowerCase().trim();
  const candidates = APP_MAP[key];
  if (!candidates) return null;

  for (const candidate of candidates) {
    // ms-settings: style URIs are always "valid"
    if (candidate.startsWith('ms-')) return candidate;
    // Simple exe names (no path) — trust the OS to find them
    if (!candidate.includes('\\') && !candidate.includes('/')) return candidate;
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Fuzzy search: try PowerShell Get-StartApps as fallback (Windows only).
 * Returns an exe path string or null.
 */
function searchStartMenu(appName) {
  if (process.platform !== 'win32') return null;
  try {
    const result = execSync(
      `powershell -Command "Get-StartApps | Where-Object {$_.Name -like '*${appName}*'} | Select-Object -First 1 -ExpandProperty AppID"`,
      { timeout: 5000, encoding: 'utf8' }
    ).trim();
    return result || null;
  } catch {
    return null;
  }
}

/**
 * Get all known app names (for suggestions).
 */
function listApps() {
  return Object.keys(APP_MAP);
}

module.exports = { resolve, searchStartMenu, listApps, APP_MAP };
