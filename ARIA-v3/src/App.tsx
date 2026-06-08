import { useState, useEffect, useRef } from "react"
import ActionFeedback from "./components/ActionFeedback"
import FloatingCard from "./components/FloatingCard"

declare global {
  interface Window {
    electronAPI: {
      sendMessage: (data: { messages: {role:string,content:string}[], screenBase64?: string, memoryContext?: string }) => void
      captureScreen: () => Promise<string | null>
      getMemory: () => Promise<{fact: string, timestamp: number}[]>
      saveMemory: (data: {fact: string, timestamp: number}[]) => Promise<boolean>
      getSystemInfo: () => Promise<{ cpu: number, ram: number, battery: number | null, charging: boolean }>
      executeIntent: (text: string) => Promise<{ success: boolean, message: string }>
      startRecording: () => Promise<boolean>
      stopRecording: () => Promise<string | null>
      onFocusInput: (cb: () => void) => void
      onChunk: (cb: (token: string) => void) => void
      onDone: (cb: () => void) => void
      onResponse: (cb: (msg: string) => void) => void
      setReminder: (msg: string, delayMs: number) => Promise<{ success: boolean }>
      getReminders: () => Promise<any[]>
      openPath: (path: string) => Promise<{ success: boolean }>
      onAction: (cb: (result: { success: boolean, message: string }) => void) => void
      analyzeScreen: (x: number, y: number) => Promise<any>
      visionAction: (action: string, contextType: string, explanation: string, screenshot: string) => Promise<any>
      onAltClick: (cb: (pos: { x: number; y: number }) => void) => void
    }
  }
}

const COMMANDS = ["/fix", "/explain", "/search", "/refactor", "/memory"]

interface VisionCard {
  analysis: any
  position: { x: number; y: number }
  isPinned: boolean
  isLoading: boolean
  actionResult: string | null
  isActionLoading: boolean
}

export default function App() {
  const [input, setInput] = useState("")
  const [messages, setMessages] = useState<{role:string,content:string}[]>([])
  const [streaming, setStreaming] = useState(false)
  const [screenBase64, setScreenBase64] = useState<string | null>(null)
  const [screenCaptured, setScreenCaptured] = useState(false)
  const [memory, setMemory] = useState<{fact: string, timestamp: number}[]>([])
  const [showMemory, setShowMemory] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [sysInfo, setSysInfo] = useState<{ cpu: number, ram: number, battery: number | null, charging: boolean } | null>(null)
  const [activeCmd, setActiveCmd] = useState<string | null>(null)
  const [actionResult, setActionResult] = useState<{ success: boolean, message: string } | null>(null)
  const [visionCard, setVisionCard] = useState<VisionCard | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const triggerVisionAnalysis = async (pos: { x: number; y: number }) => {
    setVisionCard(prev => {
      if (prev?.isPinned) return prev
      return {
        analysis: null,
        position: pos,
        isPinned: false,
        isLoading: true,
        actionResult: null,
        isActionLoading: false,
      }
    })
    try {
      const result = await window.electronAPI.analyzeScreen(pos.x, pos.y)
      if (result.success) {
        setVisionCard(prev => prev ? { ...prev, analysis: result, isLoading: false } : null)
      } else {
        setVisionCard(prev => prev?.isPinned ? prev : null)
      }
    } catch {
      setVisionCard(prev => prev?.isPinned ? prev : null)
    }
  }

  const handleVisionAction = async (action: string) => {
    if (!visionCard?.analysis) return
    setVisionCard(prev => prev ? { ...prev, isActionLoading: true, actionResult: null } : null)
    try {
      const result = await window.electronAPI.visionAction(
        action,
        visionCard.analysis.contextType,
        visionCard.analysis.explanation,
        visionCard.analysis.screenshot
      )
      setVisionCard(prev => prev ? {
        ...prev,
        isActionLoading: false,
        actionResult: result.success ? result.result : `Error: ${result.error}`,
      } : null)
    } catch (err: any) {
      setVisionCard(prev => prev ? {
        ...prev,
        isActionLoading: false,
        actionResult: `Error: ${err.message}`,
      } : null)
    }
  }

  useEffect(() => {
    if (!window.electronAPI) return

    const updateSysInfo = () => {
      window.electronAPI.getSystemInfo().then(setSysInfo).catch(() => {})
    }
    updateSysInfo()
    const sysInterval = setInterval(updateSysInfo, 5000)

    window.electronAPI.getMemory().then(setMemory).catch(() => {})

    window.electronAPI.onFocusInput(() => {
      setTimeout(() => inputRef.current?.focus(), 100)
    })

    window.electronAPI.onChunk((token) => {
      setMessages(prev => {
        const last = prev[prev.length - 1]
        if (last?.role === "assistant") {
          return [...prev.slice(0, -1), { role: "assistant", content: last.content + token }]
        }
        return [...prev, { role: "assistant", content: token }]
      })
    })

    window.electronAPI.onDone(() => {
      setStreaming(false)
      setScreenBase64(null)
      setScreenCaptured(false)
    })

    window.electronAPI.onResponse((msg) => {
      setMessages(prev => [...prev, { role: "assistant", content: msg }])
      setStreaming(false)
    })

    if (window.electronAPI.onAction) {
      window.electronAPI.onAction((result) => {
        setActionResult(result)
      })
    }

    // Global Alt+Click from main process
    window.electronAPI.onAltClick((pos: { x: number; y: number }) => {
      triggerVisionAnalysis(pos)
    })

    return () => {
      clearInterval(sysInterval)
    }
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

  const extractAndSave = async (msgs: {role:string,content:string}[]) => {
    const last = msgs[msgs.length - 1]
    if (!last || last.role !== "user") return
    const text = last.content
    const facts: string[] = []
    const nameMatch = text.match(/my name is (\w+)/i)
    if (nameMatch) facts.push("User's name is " + nameMatch[1])
    const imMatch = text.match(/i(?:'m| am) (?:a |an )?(.+?)(?:\.|,|$)/i)
    if (imMatch) facts.push("User said they are: " + imMatch[1])
    if (text.match(/i (work|study|live|like|love|hate|prefer)/i)) {
      facts.push("User mentioned: " + text.slice(0, 100))
    }
    if (facts.length > 0) {
      const current = await window.electronAPI.getMemory()
      const updated = [...current, ...facts.map(f => ({ fact: f, timestamp: Date.now() }))]
      await window.electronAPI.saveMemory(updated)
      setMemory(updated)
    }
  }

  const detectAndExecuteIntent = async (text: string): Promise<boolean> => {
    const intentPatterns = [
      /^open\s+/i, /^launch\s+/i, /^start\s+/i,
      /^search for\s+/i, /^go to\s+/i,
      /^remind me/i, /^set a reminder/i, /^set a timer/i,
      /^create a (pdf|file|note)/i, /^take a screenshot/i,
      /^what (time|day|date) is it/i, /^(mute|unmute)/i,
      /^lock (the )?(computer|screen|pc)/i,
      /^empty (the )?recycle ?bin/i,
      /^copy .+ to clipboard/i, /^what.s in my clipboard/i,
      /^(open|show) (downloads|desktop|documents|pictures)/i,
    ]
    const isIntent = intentPatterns.some(p => p.test(text.toLowerCase().trim()))
    if (!isIntent) return false
    try {
      const result = await window.electronAPI.executeIntent(text)
      setActionResult(result)
      if (result.success) {
        setMessages(prev => [
          ...prev,
          { role: "user", content: text },
          { role: "assistant", content: result.message }
        ])
        setInput("")
        return true
      }
    } catch {
      // fall through to AI
    }
    return false
  }

  const captureScreen = async () => {
    const base64 = await window.electronAPI.captureScreen()
    if (base64) { setScreenBase64(base64); setScreenCaptured(true) }
  }

  const toggleRecording = async () => {
    if (isRecording) {
      setIsRecording(false)
      const transcript = await window.electronAPI.stopRecording()
      if (transcript) setInput(transcript)
    } else {
      setIsRecording(true)
      await window.electronAPI.startRecording()
    }
  }

  const handleCommand = (cmd: string) => {
    setActiveCmd(cmd)
    const prompts: Record<string, string> = {
      "/fix": "Fix the issue in my current code",
      "/explain": "Explain what I'm looking at",
      "/search": "Search for ",
      "/refactor": "Refactor my current code",
      "/memory": ""
    }
    if (cmd === "/memory") { setShowMemory(true); return }
    setInput(prompts[cmd] || cmd + " ")
    inputRef.current?.focus()
  }

  const send = async () => {
    if (!input.trim() || streaming) return
    const text = input.trim()
    setActiveCmd(null)
    const handled = await detectAndExecuteIntent(text)
    if (handled) return
    const newMessages = [...messages, { role: "user", content: text }]
    setMessages(newMessages)
    setStreaming(true)
    extractAndSave(newMessages)
    const memoryContext = memory.length > 0
      ? "Known facts about the user: " + memory.map(m => m.fact).join(". ")
      : undefined
    window.electronAPI.sendMessage({
      messages: newMessages,
      screenBase64: screenBase64 ?? undefined,
      memoryContext
    })
    setInput("")
  }

  const clearMemory = async () => {
    await window.electronAPI.saveMemory([])
    setMemory([])
  }

  if (showMemory) {
    return (
      <div className="container">
        <div className="header drag-region">
          <div className="header-dot"></div>
          <div className="header-title">ARIA — Memory</div>
          <div className="header-btns">
            <div className="header-btn no-drag" onClick={() => setShowMemory(false)}>✕</div>
          </div>
        </div>
        <div className="messages">
          {memory.length === 0
            ? <div className="empty-state"><div className="empty-icon">🧠</div><span>No memories yet</span></div>
            : memory.map((m, i) => (
              <div key={i} className="memory-item">
                <span>{m.fact}</span>
                <span className="memory-time">{new Date(m.timestamp).toLocaleDateString()}</span>
              </div>
            ))
          }
        </div>
        <div className="action-row">
          <button className="act-primary" onClick={clearMemory}>🗑 Clear all memories</button>
        </div>
      </div>
    )
  }

  return (
    <div className="container">
      <div className="header drag-region">
        <div className="header-dot"></div>
        <div className="header-title">ARIA</div>
        {screenCaptured && <div className="header-ctx">Screen</div>}
        {memory.length > 0 && <div className="header-mem">{memory.length}m</div>}
        <div className="header-btns">
          <div className="header-btn no-drag" onClick={() => setShowMemory(true)} title="Memory">🧠</div>
          <div className="header-btn no-drag" onClick={captureScreen} title="Capture screen">
            {screenCaptured ? "📸" : "🖥"}
          </div>
        </div>
      </div>

      {sysInfo && (
        <div className="stats-bar">
          <div className="stat">CPU <b>{sysInfo.cpu}%</b></div>
          <div className="stat">RAM <b>{sysInfo.ram}%</b></div>
          {sysInfo.battery !== null && (
            <div className="stat">🔋 <b>{sysInfo.battery}%{sysInfo.charging ? "⚡" : ""}</b></div>
          )}
        </div>
      )}

      {screenCaptured && (
        <div className="ctx-bar">
          <div className="ctx-tag">mode</div>
          <div className="ctx-val">vision</div>
          <div className="ctx-sep">·</div>
          <div className="ctx-tag">screen</div>
          <div className="ctx-val ok">captured</div>
        </div>
      )}

      <div className="messages">
        {messages.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon">⬡</div>
            <span>Developer Assistant</span>
            <div className="empty-hint">Alt+Click anywhere to analyze · /commands or ask anything</div>
          </div>
        )}
        {messages.map((m, i) => (
          m.role === "user"
            ? <div key={i} className="message-user">{m.content}</div>
            : <div key={i} className="message-ai">
                <div className="message-ai-name">aria</div>
                <div className="message-ai-bubble">{m.content}</div>
              </div>
        ))}
        {streaming && <div className="typing">▋</div>}
        <ActionFeedback result={actionResult} />
        <div ref={bottomRef} />
      </div>

      <div className="pills">
        {COMMANDS.map(cmd => (
          <div
            key={cmd}
            className={`pill no-drag ${activeCmd === cmd ? "active" : ""}`}
            onClick={() => handleCommand(cmd)}
          >{cmd}</div>
        ))}
      </div>

      <div className="input-row">
        <button
          className={`mic-btn no-drag ${isRecording ? "recording" : ""}`}
          onClick={toggleRecording}
          disabled={streaming}
        >🎙</button>
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && send()}
          placeholder={screenCaptured ? "Ask about screen..." : isRecording ? "Listening..." : "Alt+Click to analyze · Ask anything..."}
          disabled={streaming}
        />
        <button className="send-btn no-drag" onClick={send} disabled={streaming}>↑</button>
      </div>

      {visionCard && (
        <FloatingCard
          analysis={visionCard.analysis}
          position={visionCard.position}
          onAction={handleVisionAction}
          onClose={() => setVisionCard(null)}
          onPin={() => setVisionCard(prev => prev ? { ...prev, isPinned: !prev.isPinned } : null)}
          isPinned={visionCard.isPinned}
          isLoading={visionCard.isLoading}
          actionResult={visionCard.actionResult}
          isActionLoading={visionCard.isActionLoading}
        />
      )}
    </div>
  )
}