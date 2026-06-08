'use strict'
const { execSync } = require('child_process')
const { logger } = require('../logging/Logger.cjs')

class ActiveAppDetector {
  detect() {
    try {
      if (process.platform === 'darwin') {
        return execSync(
          `osascript -e 'tell application "System Events" to get name of first application process whose frontmost is true'`,
          { timeout: 1000 }
        ).toString().trim()
      }
      if (process.platform === 'win32') {
        return execSync(
          `powershell -command "(Get-Process | Where-Object {$_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -ne ''} | Sort-Object CPU -Descending | Select-Object -First 1).Name"`,
          { timeout: 1500 }
        ).toString().trim()
      }
      if (process.platform === 'linux') {
        return execSync('xdotool getactivewindow getwindowname', { timeout: 1000 }).toString().trim()
      }
      return null
    } catch (err) {
      logger.warn('ActiveAppDetector', 'Detection failed', err.message)
      return null
    }
  }
}

module.exports = { ActiveAppDetector }
