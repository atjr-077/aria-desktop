// ═══════════════════════════════════════════════════════════════════
// AUTOMATION PATCH — paste these lines into electron/ipc/handlers.cjs
// ═══════════════════════════════════════════════════════════════════

// 1. ADD these requires at the top of handlers.cjs (after existing requires):
const automationEngine  = require('../services/automation/AutomationEngine.cjs');
const intentParser      = require('../services/automation/IntentParser.cjs');
const notificationSvc   = require('../services/automation/NotificationService.cjs');

// 2. Inside registerHandlers(mainWindow, logger), ADD these handlers:

  // Init automation engine with logger
  automationEngine.init(logger);

  // REPLACE the existing execute-intent handler with this:
  ipcMain.handle('execute-intent', async (_event, intentText) => {
    try {
      const parsed = intentParser.parse(intentText);
      logger.info(`[handlers] Intent parsed: ${parsed.action} (confidence ${parsed.confidence})`);
      const result = await automationEngine.execute(parsed, mainWindow);
      return result;
    } catch (err) {
      logger.error(`[handlers] execute-intent error: ${err.message}`);
      return { success: false, message: err.message };
    }
  });

  // Reminder management
  ipcMain.handle('set-reminder', async (_event, { msg, delayMs }) => {
    try {
      const result = notificationSvc.scheduleReminder(msg, delayMs);
      return { success: true, ...result };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

  ipcMain.handle('get-reminders', async () => {
    return notificationSvc.getReminders();
  });

  ipcMain.handle('open-path', async (_event, filePath) => {
    try {
      const { shell } = require('electron');
      const result = await shell.openPath(filePath);
      return { success: !result, error: result || undefined };
    } catch (err) {
      return { success: false, error: err.message };
    }
  });

// ═══════════════════════════════════════════════════════════════════
// SMART CHAT HOOK (optional) — inside the 'send-message' ipcMain.on,
// BEFORE the AI call, add this block:
// ═══════════════════════════════════════════════════════════════════

  /*
  // Auto-execute high-confidence intents before sending to AI
  const parsed = intentParser.parse(message);
  if (parsed.confidence >= 0.9 && parsed.action !== 'unknown' && parsed.action !== 'research') {
    const actionResult = await automationEngine.execute(parsed, mainWindow);
    event.sender.send('aria-action', actionResult);   // <-- renderer listens for this
    // Let AI know what happened
    systemContext += `\n\n[ARIA ACTION TAKEN]: ${actionResult.message}`;
  }
  */
