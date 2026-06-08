const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("electronAPI", {
  sendMessage: (data) => ipcRenderer.send("send-message", data),
  captureScreen: () => ipcRenderer.invoke("capture-screen"),
  getMemory: () => ipcRenderer.invoke("get-memory"),
  saveMemory: (data) => ipcRenderer.invoke("save-memory", data),
  getSystemInfo: () => ipcRenderer.invoke("get-system-info"),
  executeIntent: (text) => ipcRenderer.invoke("execute-intent", text),
  startRecording: () => ipcRenderer.invoke("start-recording"),
  stopRecording: () => ipcRenderer.invoke("stop-recording"),
  onFocusInput: (cb) => {
    ipcRenderer.removeAllListeners("focus-input")
    ipcRenderer.on("focus-input", () => cb())
  },
  onChunk: (cb) => {
    ipcRenderer.removeAllListeners("aria-chunk")
    ipcRenderer.on("aria-chunk", (_, v) => cb(v))
  },
  onDone: (cb) => {
    ipcRenderer.removeAllListeners("aria-done")
    ipcRenderer.on("aria-done", () => cb())
  },
  onResponse: (cb) => {
    ipcRenderer.removeAllListeners("aria-response")
    ipcRenderer.on("aria-response", (_, v) => cb(v))
  },
  getProviders: () => ipcRenderer.invoke("ai:getProviders"),
  setProvider: (name) => ipcRenderer.invoke("ai:setProvider", name),
  getActiveProvider: () => ipcRenderer.invoke("ai:getActiveProvider"),
  listConversations: () => ipcRenderer.invoke("conversations:list"),
  createConversation: (title) => ipcRenderer.invoke("conversations:create", title),
  loadConversation: (id) => ipcRenderer.invoke("conversations:load", id),
  deleteConversation: (id) => ipcRenderer.invoke("conversations:delete", id),
  addConversationMessage: (conversationId, message) =>
    ipcRenderer.invoke("conversations:addMessage", { conversationId, message }),
  searchConversations: (query) => ipcRenderer.invoke("conversations:search", query),
  searchMemory: (query) => ipcRenderer.invoke("memory:search", query),
  getRecentMemory: () => ipcRenderer.invoke("memory:getRecent"),
  setPreference: (key, value) => ipcRenderer.invoke("memory:setPreference", { key, value }),
  getPreference: (key) => ipcRenderer.invoke("memory:getPreference", key),
  addProject: (project) => ipcRenderer.invoke("memory:addProject", project),
  getProjects: () => ipcRenderer.invoke("memory:getProjects"),
  addGoal: (description) => ipcRenderer.invoke("memory:addGoal", description),
  getGoals: (status) => ipcRenderer.invoke("memory:getGoals", status),
  processFile: async (file) => {
    const buffer = Array.from(new Uint8Array(await file.arrayBuffer()))
    return ipcRenderer.invoke("files:process", { buffer, name: file.name })
  },
  setReminder: (msg, delayMs) => ipcRenderer.invoke("set-reminder", { msg, delayMs }),
  getReminders: () => ipcRenderer.invoke("get-reminders"),
  openPath: (filePath) => ipcRenderer.invoke("open-path", filePath),
  onAction: (cb) => ipcRenderer.on("aria-action", (_, result) => cb(result)),
  analyzeScreen: (x, y) => ipcRenderer.invoke("vision:analyze", { x, y }),
  visionAction: (action, contextType, explanation, screenshot) =>
    ipcRenderer.invoke("vision:action", { action, contextType, explanation, screenshot }),
  onAltClick: (cb) => {
    ipcRenderer.removeAllListeners("global-alt-click")
    ipcRenderer.on("global-alt-click", (_, pos) => cb(pos))
  },
})