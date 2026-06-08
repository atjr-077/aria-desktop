'use strict'

const https = require("https")
const screenshot = require("screenshot-desktop")

class VisionService {
  constructor() {
    this.apiKey = process.env.VITE_GROQ_API_KEY
    this.model = "meta-llama/llama-4-scout-17b-16e-instruct"
  }

  async analyzeAtCursor(x, y) {
    const img = await screenshot({ format: "png" })

    let base64
    try {
      const sharp = require("sharp")
      const meta = await sharp(img).metadata()
      const cropW = 500
      const cropH = 350
      const left = Math.max(0, Math.min(Math.round(x - cropW / 2), meta.width - cropW))
      const top = Math.max(0, Math.min(Math.round(y - cropH / 2), meta.height - cropH))
      const cropped = await sharp(img)
        .extract({ left, top, width: cropW, height: cropH })
        .toBuffer()
      base64 = cropped.toString("base64")
    } catch {
      base64 = img.toString("base64")
    }

    const explanation = await this.analyzeImage(base64,
      "Describe what you see in this image in 2-3 sentences. Be specific about what is visible — code, UI, text content, errors, etc.")
    const contextType = this._detectContext(explanation)
    const actions = this._getActions(contextType)
    return { explanation, contextType, actions, isActionable: true, screenshot: base64 }
  }

  async generateAction(action, contextType, explanation, screenshotBase64) {
    const prompts = {
      explain: `Explain in detail what is shown in this screen content: ${explanation}`,
      fix: `The user wants to fix this. What was seen: ${explanation}. Provide specific fix steps.`,
      summarize: `Summarize this content briefly: ${explanation}`,
      ask: `Based on this screen content: ${explanation}\nWhat are the most useful things a developer assistant could do here?`,
      improve: `Suggest improvements for this: ${explanation}`,
      debug: `Help debug this. Context: ${explanation}. Provide debugging steps.`,
    }
    const prompt = prompts[action] || `The user wants to "${action}" regarding this screen content: ${explanation}. Be concise and helpful.`
    return await this.analyzeImage(screenshotBase64, prompt)
  }

  _getActions(contextType) {
    const maps = {
      code: [
        { id: 'explain', label: '💬 Explain' },
        { id: 'fix', label: '🔧 Fix' },
        { id: 'improve', label: '✨ Improve' },
        { id: 'debug', label: '🐛 Debug' },
      ],
      error: [
        { id: 'fix', label: '🔧 Fix Error' },
        { id: 'explain', label: '💬 Explain' },
        { id: 'debug', label: '🐛 Debug' },
      ],
      ui: [
        { id: 'explain', label: '💬 Explain' },
        { id: 'improve', label: '✨ Improve' },
        { id: 'ask', label: '🤔 Suggest' },
      ],
      text: [
        { id: 'summarize', label: '📝 Summarize' },
        { id: 'explain', label: '💬 Explain' },
        { id: 'improve', label: '✨ Improve' },
      ],
      general: [
        { id: 'explain', label: '💬 Explain' },
        { id: 'summarize', label: '📝 Summarize' },
        { id: 'ask', label: '🤔 Suggest' },
      ],
    }
    return maps[contextType] || maps.general
  }

  _detectContext(text) {
    const t = text.toLowerCase()
    if (t.includes("code") || t.includes("function") || t.includes("variable") || t.includes("syntax")) return "code"
    if (t.includes("error") || t.includes("warning") || t.includes("exception") || t.includes("failed")) return "error"
    if (t.includes("button") || t.includes("menu") || t.includes("form") || t.includes("input")) return "ui"
    if (t.includes("text") || t.includes("paragraph") || t.includes("sentence") || t.includes("article")) return "text"
    return "general"
  }

  async analyzeImage(base64Image, context = "") {
    if (!this.apiKey) throw new Error("VITE_GROQ_API_KEY not set in .env")

    const prompt = context || "Analyze this screen. Describe what you see and suggest actions. Be concise."

    const body = JSON.stringify({
      model: this.model,
      messages: [{
        role: "user",
        content: [
          { type: "image_url", image_url: { url: `data:image/png;base64,${base64Image}` } },
          { type: "text", text: prompt }
        ]
      }],
      max_tokens: 512,
      temperature: 0.4
    })

    return new Promise((resolve, reject) => {
      const options = {
        hostname: "api.groq.com",
        path: "/openai/v1/chat/completions",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${this.apiKey}`,
          "Content-Length": Buffer.byteLength(body)
        }
      }
      const req = https.request(options, (res) => {
        let data = ""
        res.on("data", chunk => data += chunk)
        res.on("end", () => {
          try {
            const parsed = JSON.parse(data)
            if (parsed.error) { reject(new Error(parsed.error.message)); return }
            const text = parsed.choices?.[0]?.message?.content
            resolve(text || "No analysis returned.")
          } catch (e) { reject(e) }
        })
      })
      req.on("error", reject)
      req.write(body)
      req.end()
    })
  }
}

module.exports = new VisionService()