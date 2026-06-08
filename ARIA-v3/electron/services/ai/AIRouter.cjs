'use strict'

const { GroqProvider } = require('./providers/GroqProvider.cjs')
const { OllamaProvider } = require('./providers/OllamaProvider.cjs')
const { logger } = require('../logging/Logger.cjs')

class AIRouter {
  constructor() {
    this.providers = new Map()
    this.activeProviderName = 'groq'

    try {
      this._register(new GroqProvider())
    } catch (err) {
      logger.warn('AIRouter', 'Groq provider unavailable', err.message)
    }
    this._register(new OllamaProvider())
  }

  _register(provider) {
    this.providers.set(provider.name, provider)
    logger.info('AIRouter', `Registered provider: ${provider.name}`)
  }

  async setProvider(name) {
    const provider = this.providers.get(name)
    if (!provider) throw new Error(`Provider "${name}" not registered`)
    const available = await provider.isAvailable()
    if (!available) throw new Error(`Provider "${name}" is not available`)
    this.activeProviderName = name
    logger.info('AIRouter', `Active provider → ${name}`)
  }

  getActiveProvider() {
    const p = this.providers.get(this.activeProviderName)
    if (!p) {
      const fallback = this.providers.get('ollama')
      if (fallback) return fallback
      throw new Error('No active provider')
    }
    return p
  }

  getGroqProvider() {
    return this.providers.get('groq')
  }

  async getAvailableProviders() {
    const results = []
    for (const [name, provider] of this.providers) {
      if (await provider.isAvailable()) results.push(name)
    }
    return results
  }

  async generateResponse(messages, options) {
    return this.getActiveProvider().generateResponse(messages, options)
  }

  async streamResponse(messages, options, onChunk) {
    return this.getActiveProvider().streamResponse(messages, options, onChunk)
  }

  async analyzeImage(imageBase64, prompt, options) {
    return this.getActiveProvider().analyzeImage(imageBase64, prompt, options)
  }

  async streamVisionResponse(imageBase64, prompt, options, onChunk) {
    const provider = this.getActiveProvider()
    if (provider.name === 'groq' && provider.streamVisionResponse) {
      return provider.streamVisionResponse(imageBase64, prompt, options, onChunk)
    }
    const result = await provider.analyzeImage(imageBase64, prompt, options)
    onChunk({ delta: result.content, done: true })
  }
}

const aiRouter = new AIRouter()
module.exports = { aiRouter, AIRouter }
