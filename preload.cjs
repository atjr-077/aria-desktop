const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("electronAPI", {
  sendMessage: (data) => ipcRenderer.send("send-message", data),
  captureScreen: () => ipcRenderer.invoke("capture-screen"),
  getMemory: () => ipcRenderer.invoke("get-memory"),
  saveMemory: (data) => ipcRenderer.invoke("save-memory", data),
  getSystemInfo: () => ipcRenderer.invoke("get-system-info"),
  executeIntent: (intent) => ipcRenderer.invoke("execute-intent", intent),
  startRecording: () => ipcRenderer.invoke("start-recording"),
  stopRecording: () => ipcRenderer.invoke("stop-recording"),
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
  }
})