'use strict'

const Groq = require('groq-sdk')
const fs = require('fs')
const { BaseProvider } = require('./BaseProvider.cjs')
const { logger } = require('../../logging/Logger.cjs')

class GroqProvider extends BaseProvider {
  get name() { return 'groq' }
  get availableModels() {
    return [
      'llama-3.1-8b-instant',
      'llama3-70b-8192',
      'llama3-8b-8192',
      'mixtral-8x7b-32768',
      'gemma2-9b-it',
      'meta-llama/llama-4-scout-17b-16e-instruct',
    ]
  }

  constructor() {
    super()
    const apiKey = process.env.VITE_GROQ_API_KEY || process.env.GROQ_API_KEY
    if (!apiKey) throw new Error('GROQ API key not found in environment variables')
    this.client = new Groq({ apiKey })
    this.defaultChatModel = 'llama-3.1-8b-instant'
    this.defaultVisionModel = 'meta-llama/llama-4-scout-17b-16e-instruct'
  }

  async isAvailable() {
    try {
      await this.client.models.list()
      return true
    } catch {
      return false
    }
  }

  async generateResponse(messages, options = {}) {
    const start = Date.now()
    const model = options.model || this.defaultChatModel
    logger.info('GroqProvider', 'generateResponse', { model })
    try {
      const completion = await this.client.chat.completions.create({
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 2048,
        stream: false,
      })
      const content = completion.choices[0]?.message?.content || ''
      return this._buildTimedResponse(content, model, start, 'groq')
    } catch (err) {
      logger.error('GroqProvider', 'generateResponse failed', err.message)
      throw err
    }
  }

  async streamResponse(messages, options = {}, onChunk) {
    const model = options.model || this.defaultChatModel
    logger.info('GroqProvider', 'streamResponse', { model })
    try {
      const stream = await this.client.chat.completions.create({
        model,
        messages,
        temperature: options.temperature ?? 0.7,
        max_tokens: options.maxTokens ?? 500,
        stream: true,
      })
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || ''
        const done = chunk.choices[0]?.finish_reason != null
        if (delta) onChunk({ delta, done: false })
        if (done) onChunk({ delta: '', done: true })
      }
    } catch (err) {
      logger.error('GroqProvider', 'streamResponse failed', err.message)
      throw err
    }
  }

  async analyzeImage(imageBase64, prompt, options = {}) {
    const start = Date.now()
    const model = options.model || this.defaultVisionModel
    logger.info('GroqProvider', 'analyzeImage', { model })
    try {
      const completion = await this.client.chat.completions.create({
        model,
        messages: [{
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: `data:image/png;base64,${imageBase64}` } },
            { type: 'text', text: prompt },
          ],
        }],
        max_tokens: options.maxTokens ?? 1024,
        stream: false,
      })
      const content = completion.choices[0]?.message?.content || ''
      return this._buildTimedResponse(content, model, start, 'groq')
    } catch (err) {
      logger.error('GroqProvider', 'analyzeImage failed', err.message)
      throw err
    }
  }

  async streamVisionResponse(imageBase64, prompt, options = {}, onChunk) {
    const model = options.model || this.defaultVisionModel
    logger.info('GroqProvider', 'streamVisionResponse', { model })
    try {
      const stream = await this.client.chat.completions.create({
        model,
        messages: [{
          role: 'user',
          content: [
            { type: 'image_url', image_url: { url: `data:image/png;base64,${imageBase64}` } },
            { type: 'text', text: prompt },
          ],
        }],
        max_tokens: options.maxTokens ?? 500,
        stream: true,
      })
      for await (const chunk of stream) {
        const delta = chunk.choices[0]?.delta?.content || ''
        const done = chunk.choices[0]?.finish_reason != null
        if (delta) onChunk({ delta, done: false })
        if (done) onChunk({ delta: '', done: true })
      }
    } catch (err) {
      logger.error('GroqProvider', 'streamVisionResponse failed', err.message)
      throw err
    }
  }

  async transcribeAudio(filePath) {
    logger.info('GroqProvider', 'transcribeAudio')
    try {
      const transcription = await this.client.audio.transcriptions.create({
        file: fs.createReadStream(filePath),
        model: 'whisper-large-v3',
      })
      return transcription.text || null
    } catch (err) {
      logger.error('GroqProvider', 'transcribeAudio failed', err.message)
      return null
    }
  }
}

module.exports = { GroqProvider }
