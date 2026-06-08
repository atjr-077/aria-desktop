'use strict'

class BaseProvider {
  get name() { throw new Error('name must be implemented') }
  get availableModels() { return [] }

  async isAvailable() { throw new Error('isAvailable must be implemented') }

  async generateResponse(messages, options) {
    throw new Error('generateResponse must be implemented')
  }

  async streamResponse(messages, options, onChunk) {
    throw new Error('streamResponse must be implemented')
  }

  async analyzeImage(imageBase64, prompt, options) {
    throw new Error('analyzeImage must be implemented')
  }

  _buildTimedResponse(content, model, startTime, provider) {
    return { content, model, provider, durationMs: Date.now() - startTime }
  }
}

module.exports = { BaseProvider }
