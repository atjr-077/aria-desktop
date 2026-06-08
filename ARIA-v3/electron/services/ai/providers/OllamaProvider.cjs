'use strict'
const { BaseProvider } = require('./BaseProvider.cjs')
const { logger } = require('../../logging/Logger.cjs')

class OllamaProvider extends BaseProvider {
  get name() { return 'ollama' }
  get availableModels() { return this._models || [] }

  constructor(baseUrl = 'http://localhost:11434') {
    super()
    this.baseUrl = baseUrl
    this._models = []
    this.defaultModel = 'llama3'
  }

  async isAvailable() {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`)
      if (!res.ok) return false
      const data = await res.json()
      this._models = (data.models || []).map(m => m.name)
      logger.info('OllamaProvider', `Found ${this._models.length} local models`, this._models)
      return this._models.length > 0
    } catch {
      return false
    }
  }

  async generateResponse(messages, options = {}) {
    const start = Date.now()
    const model = options.model || this._models[0] || this.defaultModel
    logger.info('OllamaProvider', 'generateResponse', { model })
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model, messages, stream: false,
        options: { temperature: options.temperature ?? 0.7 }
      }),
    })
    if (!res.ok) throw new Error(`Ollama error: ${res.statusText}`)
    const data = await res.json()
    return this._buildTimedResponse(data.message?.content || '', model, start, 'ollama')
  }

  async streamResponse(messages, options = {}, onChunk) {
    const model = options.model || this._models[0] || this.defaultModel
    logger.info('OllamaProvider', 'streamResponse', { model })
    const res = await fetch(`${this.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, stream: true }),
    })
    if (!res.ok || !res.body) throw new Error(`Ollama stream error: ${res.statusText}`)
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const lines = decoder.decode(value).split('\n').filter(Boolean)
      for (const line of lines) {
        try {
          const parsed = JSON.parse(line)
          onChunk({ delta: parsed.message?.content || '', done: parsed.done || false })
        } catch { /* skip malformed */ }
      }
    }
  }

  async analyzeImage(imageBase64, prompt, options = {}) {
    const start = Date.now()
    const model = options.model || 'llava'
    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, images: [imageBase64], stream: false }),
    })
    if (!res.ok) throw new Error(`Ollama vision error: ${res.statusText}`)
    const data = await res.json()
    return this._buildTimedResponse(data.response || '', model, start, 'ollama')
  }
}

module.exports = { OllamaProvider }
