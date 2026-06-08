const dns = require("dns")
dns.setDefaultResultOrder("ipv4first")
dns.setServers(["8.8.8.8", "1.1.1.1", "8.8.4.4"])

const path = require("path")
require("dotenv").config({ path: path.join(__dirname, ".env") })

const { app, BrowserWindow, globalShortcut } = require("electron")
const { registerIpcHandlers } = require("./electron/ipc/handlers.cjs")
const { logger } = require("./electron/services/logging/Logger.cjs")
const { memoryManager } = require("./electron/services/memory/MemoryManager.cjs")

let mainWindow
let store

function createWindow() {
  const { width, height } = require("electron").screen.getPrimaryDisplay().workAreaSize
  mainWindow = new BrowserWindow({
    width: 400, height: 560,
    x: width - 420, y: height - 580,
    frame: false, transparent: true,
    alwaysOnTop: true, skipTaskbar: true,
    resizable: true, minWidth: 300, minHeight: 400, maxWidth: 700, maxHeight: 900,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  mainWindow.loadURL("http://localhost:5173")

  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools({ mode: "detach" })
  }

  mainWindow.once("ready-to-show", () => {
    if (store && !store.get("hasLaunched")) {
      mainWindow.show()
      store.set("hasLaunched", true)
    }
  })
}

app.whenReady().then(async () => {
  const { default: Store } = await import("electron-store")
  store = new Store()
  createWindow()
  registerIpcHandlers(mainWindow)

  try {
    const oldMemory = store.get("memory", [])
    memoryManager.migrateFromElectronStore(oldMemory)
  } catch (e) {
    logger.warn("Main", "Could not migrate old memory", e.message)
  }

  // Global Alt+Click hook
  try {
    const { uIOhook } = require("uiohook-napi")
    uIOhook.on("mousedown", (e) => {
      if (e.altKey && e.button === 1) {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("global-alt-click", { x: e.x, y: e.y })
        }
      }
    })
    uIOhook.start()
    logger.info("Main", "Global alt+click hook started")
  } catch (e) {
    logger.warn("Main", "uiohook-napi not available, alt+click disabled: " + e.message)
  }

  globalShortcut.register("CommandOrControl+Shift+Space", () => {
    if (!mainWindow) return
    if (mainWindow.isVisible()) {
      mainWindow.hide()
    } else {
      const { screen } = require("electron")
      const cursor = screen.getCursorScreenPoint()
      const display = screen.getDisplayNearestPoint(cursor)
      const bounds = display.workArea
      const winWidth = 400
      const winHeight = 560

      let x = cursor.x + 20
      let y = cursor.y + 20

      if (x + winWidth > bounds.x + bounds.width) x = cursor.x - winWidth - 20
      if (y + winHeight > bounds.y + bounds.height) y = cursor.y - winHeight - 20

      mainWindow.setPosition(x, y)
      mainWindow.show()
      mainWindow.focus()
      mainWindow.webContents.send("focus-input")
    }
  })

  logger.info("Main", "ARIA started")
})

app.on("will-quit", () => {
  try {
    const { uIOhook } = require("uiohook-napi")
    uIOhook.stop()
  } catch {}
  globalShortcut.unregisterAll()
})