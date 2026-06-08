'use strict'
const { clipboard } = require('electron')
const { logger } = require('../logging/Logger.cjs')

class ClipboardReader {
  read() {
    try {
      const text = clipboard.readText()
      return text.trim() || null
    } catch (err) {
      logger.warn('ClipboardReader', 'Failed to read clipboard', err.message)
      return null
    }
  }
}

module.exports = { ClipboardReader }
