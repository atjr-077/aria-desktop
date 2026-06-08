'use strict'

const fs = require('fs')
const path = require('path')
const { app } = require('electron')
const { v4: uuid } = require('uuid')
const { logger } = require('../logging/Logger.cjs')

const DEFAULT_STORE = {
  preferences: [],
  projects: [],
  goals: [],
  entries: [],
  version: 1,
}

class MemoryManager {
  constructor() {
    this.dir = null
    this.filePath = null
    this.store = { ...DEFAULT_STORE }
    this._initialized = false
  }

  _ensureInit() {
    if (this._initialized) return
    this.dir = path.join(app.getPath('userData'), 'memory')
    fs.mkdirSync(this.dir, { recursive: true })
    this.filePath = path.join(this.dir, 'memory.json')
    this.store = this._load()
    this._initialized = true
    logger.info('MemoryManager', `Loaded ${this.store.entries.length} memory entries`)
  }

  _load() {
    if (!fs.existsSync(this.filePath)) return { ...DEFAULT_STORE }
    try {
      return JSON.parse(fs.readFileSync(this.filePath, 'utf-8'))
    } catch {
      return { ...DEFAULT_STORE }
    }
  }

  _persist() {
    this._ensureInit()
    fs.writeFileSync(this.filePath, JSON.stringify(this.store, null, 2))
  }

  setPreference(key, value) {
    this._ensureInit()
    const existing = this.store.preferences.find(p => p.key === key)
    if (existing) { existing.value = value; existing.updatedAt = Date.now() }
    else this.store.preferences.push({ key, value, updatedAt: Date.now() })
    this._persist()
  }

  getPreference(key) {
    this._ensureInit()
    return this.store.preferences.find(p => p.key === key)
  }

  addProject(project) {
    this._ensureInit()
    const full = { ...project, id: uuid(), createdAt: Date.now(), updatedAt: Date.now() }
    this.store.projects.push(full)
    this._persist()
    return full
  }

  getProjects() {
    this._ensureInit()
    return this.store.projects
  }

  updateProject(id, updates) {
    this._ensureInit()
    const p = this.store.projects.find(p => p.id === id)
    if (!p) return
    Object.assign(p, updates, { updatedAt: Date.now() })
    this._persist()
  }

  addGoal(description) {
    this._ensureInit()
    const goal = { id: uuid(), description, status: 'active', createdAt: Date.now(), updatedAt: Date.now() }
    this.store.goals.push(goal)
    this._persist()
    return goal
  }

  getGoals(status) {
    this._ensureInit()
    return status ? this.store.goals.filter(g => g.status === status) : this.store.goals
  }

  remember(content, category = 'fact', keywords = [], importance = 5) {
    this._ensureInit()
    const entry = {
      id: uuid(), category, content, keywords, importance,
      createdAt: Date.now(), lastAccessedAt: Date.now(), accessCount: 0,
    }
    this.store.entries.push(entry)
    this._prune()
    this._persist()
    logger.info('MemoryManager', `Remembered: ${content.slice(0, 60)}`)
    return entry
  }

  search(query, limit = 5) {
    this._ensureInit()
    const q = query.toLowerCase()
    const results = this.store.entries
      .filter(e =>
        e.content.toLowerCase().includes(q) ||
        e.keywords.some(k => k.toLowerCase().includes(q))
      )
      .sort((a, b) => b.importance - a.importance || b.lastAccessedAt - a.lastAccessedAt)
      .slice(0, limit)
    results.forEach(e => { e.lastAccessedAt = Date.now(); e.accessCount++ })
    if (results.length > 0) this._persist()
    return results
  }

  getRecentEntries(limit = 10) {
    this._ensureInit()
    return [...this.store.entries]
      .sort((a, b) => b.lastAccessedAt - a.lastAccessedAt)
      .slice(0, limit)
  }

  clearAll() {
    this._ensureInit()
    this.store.entries = []
    this._persist()
    logger.info('MemoryManager', 'Cleared all memory entries')
  }

  replaceLegacyEntries(facts) {
    this._ensureInit()
    this.store.entries = facts.map(f => ({
      id: uuid(),
      category: 'fact',
      content: f.fact || f.content || String(f),
      keywords: [],
      importance: 5,
      createdAt: f.timestamp || Date.now(),
      lastAccessedAt: f.timestamp || Date.now(),
      accessCount: 0,
    }))
    this._persist()
  }

  migrateFromElectronStore(oldMemoryArray = []) {
    this._ensureInit()
    if (!Array.isArray(oldMemoryArray) || oldMemoryArray.length === 0) return
    let migrated = 0
    for (const item of oldMemoryArray) {
      const content = typeof item === 'string' ? item : (item.fact || JSON.stringify(item))
      if (!this.store.entries.some(e => e.content === content)) {
        this.remember(content, 'fact', [], 5)
        migrated++
      }
    }
    if (migrated > 0) {
      logger.info('MemoryManager', `Migrated ${migrated} entries from electron-store`)
    }
  }

  _prune() {
    const MAX = 500
    if (this.store.entries.length <= MAX) return
    this.store.entries = this.store.entries
      .sort((a, b) => (b.importance * 2 + b.accessCount) - (a.importance * 2 + a.accessCount))
      .slice(0, MAX)
    logger.info('MemoryManager', 'Pruned entries to 500')
  }
}

const memoryManager = new MemoryManager()
module.exports = { memoryManager, MemoryManager }
