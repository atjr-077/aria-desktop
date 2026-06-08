'use strict'

const automationEngine = require('../services/automation/AutomationEngine.cjs');
const intentParser = require('../services/automation/IntentParser.cjs');
const notificationSvc = require('../services/automation/NotificationService.cjs');
const visionService = require('../services/vision/VisionService.cjs');
const path = require('path')
const fs = require('fs')
const { exec } = require('child_process')
const { ipcMain } = require('electron')
const screenshot = require('screenshot-desktop')
const { aiRouter } = require('../services/ai/AIRouter.cjs')
const { contextBuilder } = require('../services/context/ContextBuilder.cjs')
const { memoryManager } = require('../services/memory/MemoryManager.cjs')
const { conversationManager } = require('../services/conversations/ConversationManager.cjs')
const { fileProcessor } = require('../services/files/FileProcessor.cjs')
const { logger } = require('../services/logging/Logger.cjs')

let mainWindowRef = null
let recording = null

function registerIpcHandlers(mainWindow) {
  mainWindowRef = mainWindow

  const channels = [
    'capture-screen', 'get-memory', 'save-memory', 'get-system-info',
    'execute-intent', 'start-recording', 'stop-recording',
    'ai:getProviders', 'ai:setProvider', 'ai:getActiveProvider',
    'conversations:list', 'conversations:create', 'conversations:load',
    'conversations:delete', 'conversations:addMessage', 'conversations:search',
    'memory:search', 'memory:getRecent', 'memory:setPreference',
    'memory:getPreference', 'memory:addProject', 'memory:getProjects',
    'memory:addGoal', 'memory:getGoals', 'files:process',
    'set-reminder', 'get-reminders', 'open-path',
    'vision:analyze', 'vision:action',
  ]
  channels.forEach(ch => ipcMain.removeHandler(ch))

  ipcMain.on('send-message', async (event, payload) => {
    const { messages, screenBase64, memoryContext } = payload
    try {
      const recentMemory = memoryManager.getRecentEntries(5)
      const ctx = await contextBuilder.build(messages || [], recentMemory, null)
      const contextInjection = contextBuilder.toSystemPromptInjection(ctx)
      let systemContent = 'You are ARIA, a concise desktop AI assistant. Keep responses short and helpful. Respond in plain text only, no markdown.'
      if (memoryContext) systemContent += ' ' + memoryContext
      systemContent += '\n' + contextInjection
      if (screenBase64) {
        const prompt = messages[messages.length - 1]?.content || 'What do you see?'
        await aiRouter.streamVisionResponse(screenBase64, prompt, { maxTokens: 500 }, (chunk) => {
          if (chunk.delta) event.reply('aria-chunk', chunk.delta)
        })
        event.reply('aria-done')
        return
      }
      const enrichedMessages = [
        { role: 'system', content: systemContent },
        ...messages,
      ]
      await aiRouter.streamResponse(enrichedMessages, { maxTokens: 500 }, (chunk) => {
        if (chunk.delta) event.reply('aria-chunk', chunk.delta)
      })
      event.reply('aria-done')
    } catch (err) {
      logger.error('IPC:send-message', 'Failed', err.message)
      event.reply('aria-response', 'Error: ' + err.message)
      event.reply('aria-done')
    }
  })

  ipcMain.handle('capture-screen', async () => {
    try {
      mainWindowRef.hide()
      await new Promise(r => setTimeout(r, 300))
      const img = await screenshot({ format: 'png' })
      mainWindowRef.show()
      logger.info('IPC:capture-screen', 'Screen captured')
      return img.toString('base64')
    } catch (err) {
      logger.error('IPC:capture-screen', 'Failed', err.message)
      mainWindowRef.show()
      return null
    }
  })

  ipcMain.handle('get-memory', async () => {
    try {
      const entries = memoryManager.getRecentEntries(50)
      return entries.map(e => ({ fact: e.content, timestamp: e.createdAt }))
    } catch (err) {
      logger.error('IPC:get-memory', 'Failed', err.message)
      return []
    }
  })

  ipcMain.handle('save-memory', async (_, data) => {
    try {
      if (Array.isArray(data)) {
        if (data.length === 0) { memoryManager.clearAll(); return true }
        memoryManager.replaceLegacyEntries(data)
        return true
      }
      if (data && data.content) {
        memoryManager.remember(data.content, data.category || 'fact', data.keywords || [], data.importance || 5)
        return true
      }
      return false
    } catch (err) {
      logger.error('IPC:save-memory', 'Failed', err.message)
      throw err
    }
  })

  ipcMain.handle('get-system-info', async () => {
    try {
      const si = await import('systeminformation')
      const [cpu, mem, battery] = await Promise.all([
        si.default.currentLoad(),
        si.default.mem(),
        si.default.battery(),
      ])
      return {
        cpu: Math.round(cpu.currentLoad),
        ram: Math.round((mem.used / mem.total) * 100),
        battery: battery.hasBattery ? Math.round(battery.percent) : null,
        charging: battery.isCharging,
      }
    } catch (err) {
      logger.error('IPC:get-system-info', 'Failed', err.message)
      return { cpu: 0, ram: 0, battery: null, charging: false }
    }
  })

  ipcMain.handle('execute-intent', async (_, intentText) => {
    try {
      const text = typeof intentText === 'string'
        ? intentText
        : intentText.query || intentText.target || JSON.stringify(intentText)
      const parsed = intentParser.parse(text)
      logger.info('IPC:execute-intent', `Action: ${parsed.action} confidence: ${parsed.confidence}`)
      const result = await automationEngine.execute(parsed, mainWindowRef)
      return result
    } catch (err) {
      logger.error('IPC:execute-intent', 'Failed', err.message)
      return { success: false, message: err.message }
    }
  })

  ipcMain.handle('start-recording', async () => {
    try {
      const record = require('node-record-lpcm16')
      const tmpFile = path.join(__dirname, '../../tmp_audio.wav')
      const fileStream = fs.createWriteStream(tmpFile)
      recording = record.record({ sampleRateHertz: 16000, threshold: 0, verbose: false, recordProgram: 'sox', silence: '10.0' })
      recording.stream().pipe(fileStream)
      logger.info('IPC:start-recording', 'Recording started')
      return true
    } catch (err) {
      logger.error('IPC:start-recording', 'Failed', err.message)
      return false
    }
  })

  ipcMain.handle('stop-recording', async () => {
    try {
      if (!recording) return null
      recording.stop()
      recording = null
      await new Promise(r => setTimeout(r, 500))
      const tmpFile = path.join(__dirname, '../../tmp_audio.wav')
      if (!fs.existsSync(tmpFile)) return null
      const audioData = fs.readFileSync(tmpFile)
      if (audioData.length < 1000) { fs.unlinkSync(tmpFile); return null }
      const groq = aiRouter.getGroqProvider()
      let transcript = null
      if (groq) transcript = await groq.transcribeAudio(tmpFile)
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
      logger.info('IPC:stop-recording', 'Recording stopped')
      return transcript
    } catch (err) {
      logger.error('IPC:stop-recording', 'Failed', err.message)
      return null
    }
  })

  ipcMain.handle('ai:getProviders', async () => aiRouter.getAvailableProviders())
  ipcMain.handle('ai:setProvider', async (_, name) => aiRouter.setProvider(name))
  ipcMain.handle('ai:getActiveProvider', () => aiRouter.activeProviderName)

  ipcMain.handle('conversations:list', async () => conversationManager.listAll())
  ipcMain.handle('conversations:create', async (_, title) => conversationManager.create(title))
  ipcMain.handle('conversations:load', async (_, id) => conversationManager.load(id))
  ipcMain.handle('conversations:delete', async (_, id) => conversationManager.delete(id))
  ipcMain.handle('conversations:addMessage', async (_, { conversationId, message }) =>
    conversationManager.addMessage(conversationId, message))
  ipcMain.handle('conversations:search', async (_, query) => conversationManager.search(query))

  ipcMain.handle('memory:search', async (_, query) => memoryManager.search(query))
  ipcMain.handle('memory:getRecent', async () => memoryManager.getRecentEntries())
  ipcMain.handle('memory:setPreference', async (_, { key, value }) => {
    memoryManager.setPreference(key, value)
    return true
  })
  ipcMain.handle('memory:getPreference', async (_, key) => memoryManager.getPreference(key))
  ipcMain.handle('memory:addProject', async (_, project) => memoryManager.addProject(project))
  ipcMain.handle('memory:getProjects', async () => memoryManager.getProjects())
  ipcMain.handle('memory:addGoal', async (_, description) => memoryManager.addGoal(description))
  ipcMain.handle('memory:getGoals', async (_, status) => memoryManager.getGoals(status))

  ipcMain.handle('files:process', async (_, { buffer, name }) => {
    return fileProcessor.processBuffer(Buffer.from(buffer), name)
  })

  automationEngine.init(logger)
 

  ipcMain.handle('set-reminder', async (_, { msg, delayMs }) => {
    try {
      const result = notificationSvc.scheduleReminder(msg, delayMs)
      return { success: true, ...result }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('get-reminders', async () => {
    return notificationSvc.getReminders()
  })

  ipcMain.handle('open-path', async (_, filePath) => {
    try {
      const { shell } = require('electron')
      const result = await shell.openPath(filePath)
      return { success: !result, error: result || undefined }
    } catch (err) {
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('vision:analyze', async (_, { x, y }) => {
    try {
      const result = await visionService.analyzeAtCursor(x, y)
      return { success: true, ...result }
    } catch (err) {
      logger.error('IPC:vision:analyze', 'Failed', err.message)
      return { success: false, error: err.message }
    }
  })

  ipcMain.handle('vision:action', async (_, { action, contextType, explanation, screenshot }) => {
    try {
      const result = await visionService.generateAction(action, contextType, explanation, screenshot)
      return { success: true, result }
    } catch (err) {
      logger.error('IPC:vision:action', 'Failed', err.message)
      return { success: false, error: err.message }
    }
  })

  logger.info('IPC', 'All handlers registered successfully')
}

module.exports = { registerIpcHandlers }
