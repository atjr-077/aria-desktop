'use strict'
const fs = require('fs')
const path = require('path')
const { app } = require('electron')
const { v4: uuid } = require('uuid')
const { logger } = require('../logging/Logger.cjs')

class ConversationManager {
  constructor() {
    this.dir = null
    this._initialized = false
  }

  _ensureInit() {
    if (this._initialized) return
    this.dir = path.join(app.getPath('userData'), 'conversations')
    fs.mkdirSync(this.dir, { recursive: true })
    this._initialized = true
    logger.info('ConversationManager', `Storage at ${this.dir}`)
  }

  _filePath(id) {
    this._ensureInit()
    return path.join(this.dir, `${id}.json`)
  }

  create(title = 'New Conversation') {
    const conv = {
      id: uuid(), title,
      createdAt: Date.now(), updatedAt: Date.now(),
      messages: [], tags: [],
    }
    this._save(conv)
    logger.info('ConversationManager', `Created: ${conv.id}`)
    return conv
  }

  _save(conv) {
    conv.updatedAt = Date.now()
    fs.writeFileSync(this._filePath(conv.id), JSON.stringify(conv, null, 2))
  }

  load(id) {
    const fp = this._filePath(id)
    if (!fs.existsSync(fp)) return null
    try { return JSON.parse(fs.readFileSync(fp, 'utf-8')) }
    catch (err) { logger.error('ConversationManager', `Load failed: ${id}`, err.message); return null }
  }

  listAll() {
    this._ensureInit()
    try {
      return fs.readdirSync(this.dir)
        .filter(f => f.endsWith('.json'))
        .map(f => this.load(f.replace('.json', '')))
        .filter(Boolean)
        .map(c => ({
          id: c.id, title: c.title,
          createdAt: c.createdAt, updatedAt: c.updatedAt,
          messageCount: c.messages.length,
          preview: c.messages.at(-1)?.content?.slice(0, 100) || '',
        }))
        .sort((a, b) => b.updatedAt - a.updatedAt)
    } catch (err) {
      logger.error('ConversationManager', 'listAll failed', err.message)
      return []
    }
  }

  delete(id) {
    const fp = this._filePath(id)
    if (fs.existsSync(fp)) fs.unlinkSync(fp)
    logger.info('ConversationManager', `Deleted: ${id}`)
  }

  addMessage(conversationId, message) {
    const conv = this.load(conversationId)
    if (!conv) throw new Error(`Conversation not found: ${conversationId}`)
    const full = { ...message, id: uuid(), timestamp: Date.now() }
    conv.messages.push(full)
    if (conv.messages.length === 1 && message.role === 'user') {
      conv.title = message.content.slice(0, 60)
    }
    this._save(conv)
    return full
  }

  search(query) {
    const q = query.toLowerCase()
    return this.listAll().filter(
      s => s.title.toLowerCase().includes(q) || s.preview.toLowerCase().includes(q)
    )
  }
}

const conversationManager = new ConversationManager()
module.exports = { conversationManager, ConversationManager }
