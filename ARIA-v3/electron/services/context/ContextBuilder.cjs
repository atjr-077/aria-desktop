'use strict'
const { ClipboardReader } = require('./ClipboardReader.cjs')
const { ActiveAppDetector } = require('./ActiveAppDetector.cjs')
const { logger } = require('../logging/Logger.cjs')

class ContextBuilder {
  constructor() {
    this.clipboardReader = new ClipboardReader()
    this.appDetector = new ActiveAppDetector()
  }

  async build(conversationHistory = [], recentMemory = [], currentProject = null) {
    logger.debug('ContextBuilder', 'Building context snapshot')
    return {
      activeApplication: this.appDetector.detect(),
      clipboardContent: this.clipboardReader.read(),
      conversationHistory: conversationHistory.slice(-10),
      recentMemory: recentMemory.slice(0, 5),
      currentProject,
      timestamp: Date.now(),
    }
  }

  toSystemPromptInjection(ctx) {
    const parts = ['[ARIA CONTEXT]']
    if (ctx.activeApplication) parts.push(`Active app: ${ctx.activeApplication}`)
    if (ctx.clipboardContent)  parts.push(`Clipboard: ${ctx.clipboardContent.slice(0, 400)}`)
    if (ctx.currentProject)    parts.push(`Current project: ${ctx.currentProject.name} — ${ctx.currentProject.description}`)
    if (ctx.recentMemory.length > 0) {
      parts.push('Relevant memory:')
      ctx.recentMemory.forEach(m => parts.push(`  • ${m.content}`))
    }
    parts.push('[/ARIA CONTEXT]')
    return parts.join('\n')
  }
}

const contextBuilder = new ContextBuilder()
module.exports = { contextBuilder, ContextBuilder }
