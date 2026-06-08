// ═══════════════════════════════════════════════════════════════════
// PRELOAD PATCH — add these lines inside the contextBridge.exposeInMainWorld
// object in preload.cjs (alongside the existing channels)
// ═══════════════════════════════════════════════════════════════════

  // Automation
  executeIntent: (text)           => ipcRenderer.invoke('execute-intent', text),
  setReminder:   (msg, delayMs)   => ipcRenderer.invoke('set-reminder', { msg, delayMs }),
  getReminders:  ()               => ipcRenderer.invoke('get-reminders'),
  openPath:      (filePath)       => ipcRenderer.invoke('open-path', filePath),

  // Action feedback event (fires when automation runs during chat)
  onAction: (callback) => ipcRenderer.on('aria-action', (_event, result) => callback(result)),
