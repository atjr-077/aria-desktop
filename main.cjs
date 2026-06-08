const { app, BrowserWindow, ipcMain, globalShortcut } = require("electron")
const path = require("path")
const https = require("https")
const fs = require("fs")
const screenshot = require("screenshot-desktop")
require("dotenv").config({ path: path.join(__dirname, ".env") })

let mainWindow
let recording = null
let store

function createWindow() {
  const { width, height } = require("electron").screen.getPrimaryDisplay().workAreaSize
  mainWindow = new BrowserWindow({
    width: 400, height: 560,
    x: width - 420, y: height - 580,
    frame: false, transparent: true,
    alwaysOnTop: true, skipTaskbar: true,
    resizable: true,
    minWidth: 300, minHeight: 400,
    maxWidth: 700, maxHeight: 900,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  mainWindow.loadURL("http://localhost:5173")
  mainWindow.webContents.openDevTools({ mode: "detach" })
}
app.whenReady().then(async () => {
  const { default: Store } = await import("electron-store")
  store = new Store()
  createWindow()
  globalShortcut.register("CommandOrControl+Shift+Space", () => {
    mainWindow && (mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show())
  })
})

// Memory
ipcMain.handle("get-memory", () => {
  return store ? store.get("memory", []) : []
})

ipcMain.handle("save-memory", (_, data) => {
  if (store) store.set("memory", data)
  return true
})

// Screen capture
ipcMain.handle("capture-screen", async () => {
  try {
    mainWindow.hide()
    await new Promise(r => setTimeout(r, 300))
    const img = await screenshot({ format: "png" })
    mainWindow.show()
    return img.toString("base64")
  } catch (e) {
    mainWindow.show()
    return null
  }
})

// Start recording
ipcMain.handle("start-recording", async () => {
  try {
    const record = require("node-record-lpcm16")
    const tmpFile = path.join(__dirname, "tmp_audio.wav")
    const fileStream = fs.createWriteStream(tmpFile)
    recording = record.record({
      sampleRateHertz: 16000,
      threshold: 0,
      verbose: false,
      recordProgram: "sox",
      silence: "10.0"
    })
    recording.stream().pipe(fileStream)
    return true
  } catch (e) {
    console.log("[ARIA] Record error:", e.message)
    return false
  }
})

// Stop recording and transcribe
ipcMain.handle("stop-recording", async () => {
  try {
    if (!recording) return null
    recording.stop()
    recording = null
    await new Promise(r => setTimeout(r, 500))
    const tmpFile = path.join(__dirname, "tmp_audio.wav")
    if (!fs.existsSync(tmpFile)) return null
    const audioData = fs.readFileSync(tmpFile)
    if (audioData.length < 1000) { fs.unlinkSync(tmpFile); return null }
    const apiKey = process.env.VITE_GROQ_API_KEY
    const boundary = "----FormBoundary" + Math.random().toString(36).slice(2)
    const CRLF = "\r\n"
    const header = Buffer.from(
      "--" + boundary + CRLF +
      'Content-Disposition: form-data; name="file"; filename="audio.wav"' + CRLF +
      "Content-Type: audio/wav" + CRLF + CRLF
    )
    const modelPart = Buffer.from(
      CRLF + "--" + boundary + CRLF +
      'Content-Disposition: form-data; name="model"' + CRLF + CRLF +
      "whisper-large-v3" + CRLF +
      "--" + boundary + "--" + CRLF
    )
    const body = Buffer.concat([header, audioData, modelPart])
    return new Promise((resolve) => {
      const options = {
        hostname: "api.groq.com",
        path: "/openai/v1/audio/transcriptions",
        method: "POST",
        headers: {
          "Authorization": "Bearer " + apiKey,
          "Content-Type": "multipart/form-data; boundary=" + boundary,
          "Content-Length": body.length
        }
      }
      const req = https.request(options, (res) => {
        let data = ""
        res.on("data", c => data += c)
        res.on("end", () => {
          try {
            fs.unlinkSync(tmpFile)
            const parsed = JSON.parse(data)
            resolve(parsed.text || null)
          } catch { resolve(null) }
        })
      })
      req.on("error", () => resolve(null))
      req.write(body)
      req.end()
    })
  } catch (e) {
    return null
  }
})

// Chat
ipcMain.on("send-message", (event, payload) => {
  const { messages, screenBase64, memoryContext } = payload
  const apiKey = process.env.VITE_GROQ_API_KEY
  if (!apiKey) {
    event.reply("aria-response", "Error: No API key found in .env")
    event.reply("aria-done")
    return
  }

  const model = screenBase64 ? "meta-llama/llama-4-scout-17b-16e-instruct" : "llama-3.1-8b-instant"

  let apiMessages = [{
    role: "system",
    content: "You are ARIA, a concise desktop AI assistant. Keep responses short and helpful. Respond in plain text only, no markdown." +
      (memoryContext ? " " + memoryContext : "")
  }]

  if (screenBase64) {
    apiMessages.push({
      role: "user",
      content: [
        { type: "image_url", image_url: { url: "data:image/png;base64," + screenBase64 } },
        { type: "text", text: messages[messages.length - 1]?.content || "What do you see on my screen?" }
      ]
    })
  } else {
    apiMessages = apiMessages.concat(messages)
  }

  const body = JSON.stringify({ model, messages: apiMessages, stream: true, max_tokens: 500 })
  const options = {
    hostname: "api.groq.com",
    path: "/openai/v1/chat/completions",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + apiKey
    }
  }

  const req = https.request(options, (res) => {
    let buffer = ""
    res.on("data", (chunk) => {
      buffer += chunk.toString()
      const lines = buffer.split("\n")
      buffer = lines.pop()
      for (const line of lines) {
        if (!line.startsWith("data: ")) continue
        const data = line.slice(6).trim()
        if (data === "[DONE]") { event.reply("aria-done"); return }
        try {
          const parsed = JSON.parse(data)
          const token = parsed.choices?.[0]?.delta?.content
          if (token) event.reply("aria-chunk", token)
        } catch {}
      }
    })
    res.on("end", () => event.reply("aria-done"))
  })

  req.on("error", (e) => {
    event.reply("aria-response", "Error: " + e.message)
    event.reply("aria-done")
  })
  req.write(body)
  req.end()
})

app.on("will-quit", () => globalShortcut.unregisterAll())