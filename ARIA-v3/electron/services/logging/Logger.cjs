'use strict'
const fs = require('fs')
const path = require('path')
const { app } = require('electron')

class Logger {
  constructor() {
    this.logFile = null
  }

  _getLogDir() {
    try {
      if (app?.getPath) return path.join(app.getPath('userData'), 'logs')
    } catch { /* app not ready */ }
    return path.join(process.cwd(), 'data', 'logs')
  }

  _ensureLogFile() {
    if (this.logFile) return
    const logDir = this._getLogDir()
    fs.mkdirSync(logDir, { recursive: true })
    const date = new Date().toISOString().split('T')[0]
    this.logFile = path.join(logDir, `aria-${date}.log`)
  }

  _write(level, context, message, data) {
    this._ensureLogFile()
    const entry = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      context,
      message,
      ...(data !== undefined ? { data } : {}),
    })
    const isDev = app?.isPackaged === false || process.env.NODE_ENV === 'development'
    if (isDev) process.stdout.write(entry + '\n')
    fs.appendFileSync(this.logFile, entry + '\n')
  }

  debug(context, message, data) { this._write('debug', context, message, data) }
  info(context, message, data)  { this._write('info',  context, message, data) }
  warn(context, message, data)  { this._write('warn',  context, message, data) }
  error(context, message, data) { this._write('error', context, message, data) }
}

const logger = new Logger()
module.exports = { logger }
