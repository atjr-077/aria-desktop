import { useEffect, useRef, useState } from 'react'

interface Action {
  id: string
  label: string
}

interface Analysis {
  explanation: string
  contextType: string
  actions: Action[]
  isActionable: boolean
}

interface FloatingCardProps {
  analysis: Analysis | null
  position: { x: number; y: number }
  onAction: (action: string) => void
  onClose: () => void
  onPin: () => void
  isPinned: boolean
  isLoading: boolean
  actionResult: string | null
  isActionLoading: boolean
}

const CONTEXT_ICONS: Record<string, string> = {
  code: '💻', error: '🔴', ui: '🖱', text: '📄', general: '👁',
}

const CONTEXT_LABELS: Record<string, string> = {
  code: 'Code', error: 'Error', ui: 'UI Element', text: 'Document', general: 'Analysis',
}

export default function FloatingCard({
  analysis, position, onAction, onClose, onPin,
  isPinned, isLoading, actionResult, isActionLoading,
}: FloatingCardProps) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardPos, setCardPos] = useState({ x: 0, y: 0 })
  const [followUp, setFollowUp] = useState("")
  const CARD_W = 300

  useEffect(() => {
    const wx = position.x - window.screenX
    const wy = position.y - window.screenY
    const ww = window.innerWidth
    const wh = window.innerHeight
    let x = wx + 20
    let y = wy + 20
    if (wx > ww / 2) x = wx - CARD_W - 20
    if (wy > wh / 2) y = wy - 260 - 20
    x = Math.max(8, Math.min(x, ww - CARD_W - 8))
    y = Math.max(8, Math.min(y, wh - 8))
    setCardPos({ x, y })
  }, [position])

  const contextType = analysis?.contextType || 'general'
  const icon = CONTEXT_ICONS[contextType] || '👁'
  const label = CONTEXT_LABELS[contextType] || 'Analysis'

  const handleFollowUp = () => {
    if (!followUp.trim()) return
    onAction(`custom:${followUp.trim()}`)
    setFollowUp("")
  }

  return (
    <div ref={cardRef} style={{
      position: 'fixed', left: cardPos.x, top: cardPos.y,
      width: CARD_W, zIndex: 9999,
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      fontSize: 12, pointerEvents: 'all',
    }}>
      <div style={{
        background: 'rgba(18,18,24,0.97)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 10,
        boxShadow: '0 8px 32px rgba(0,0,0,0.6), 0 0 0 1px rgba(99,102,241,0.2)',
        overflow: 'hidden',
        backdropFilter: 'blur(12px)',
      }}>
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center',
          padding: '8px 10px',
          borderBottom: '1px solid rgba(255,255,255,0.07)', gap: 6,
        }}>
          <span style={{ fontSize: 13 }}>{icon}</span>
          <span style={{ color: '#a5b4fc', fontWeight: 600, fontSize: 11, flex: 1, letterSpacing: '0.03em' }}>
            ARIA · {label}
          </span>
          <button onClick={onPin} title={isPinned ? 'Unpin' : 'Pin'} style={{
            background: isPinned ? 'rgba(99,102,241,0.3)' : 'transparent',
            border: 'none', color: isPinned ? '#a5b4fc' : 'rgba(255,255,255,0.4)',
            cursor: 'pointer', padding: '2px 4px', borderRadius: 4, fontSize: 11,
          }}>📌</button>
          <button onClick={onClose} style={{
            background: 'transparent', border: 'none',
            color: 'rgba(255,255,255,0.4)', cursor: 'pointer',
            padding: '2px 4px', borderRadius: 4, fontSize: 13, lineHeight: 1,
          }}>×</button>
        </div>

        {/* Body */}
        <div style={{ padding: '10px 12px' }}>
          {isLoading ? (
            <div style={{ color: 'rgba(255,255,255,0.5)', display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0' }}>
              <span>⬡</span><span>Analyzing...</span>
            </div>
          ) : (
            <>
              <div style={{
                color: 'rgba(255,255,255,0.82)', lineHeight: 1.5,
                marginBottom: 10, fontSize: 11.5,
              }}>
                {analysis?.explanation}
              </div>

              {/* Action buttons */}
              {analysis?.actions && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                  {analysis.actions.map((action) => (
                    <button key={action.id} onClick={() => onAction(action.id)}
                      disabled={isActionLoading}
                      style={{
                        background: 'rgba(99,102,241,0.15)',
                        border: '1px solid rgba(99,102,241,0.35)',
                        color: '#a5b4fc', borderRadius: 5,
                        padding: '4px 9px', fontSize: 11,
                        cursor: isActionLoading ? 'not-allowed' : 'pointer',
                        opacity: isActionLoading ? 0.6 : 1,
                      }}
                    >{action.label}</button>
                  ))}
                </div>
              )}

              {/* Follow-up input */}
              <div style={{ display: 'flex', gap: 5 }}>
                <input
                  value={followUp}
                  onChange={e => setFollowUp(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleFollowUp()}
                  placeholder="Ask a follow-up..."
                  style={{
                    flex: 1, background: 'rgba(255,255,255,0.06)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: 6, color: 'white', padding: '5px 8px',
                    fontSize: 11, outline: 'none',
                  }}
                />
                <button onClick={handleFollowUp} disabled={isActionLoading || !followUp.trim()}
                  style={{
                    background: 'rgba(99,102,241,0.3)',
                    border: '1px solid rgba(99,102,241,0.5)',
                    color: '#a5b4fc', borderRadius: 6,
                    padding: '5px 10px', fontSize: 11, cursor: 'pointer',
                  }}>↑</button>
              </div>
            </>
          )}

          {/* Action result */}
          {(actionResult || isActionLoading) && (
            <div style={{
              marginTop: 10, padding: '8px 10px',
              background: 'rgba(255,255,255,0.04)',
              borderRadius: 6, border: '1px solid rgba(255,255,255,0.07)',
              color: isActionLoading ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.85)',
              fontSize: 11, lineHeight: 1.5,
              maxHeight: 140, overflowY: 'auto',
              whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            }}>
              {isActionLoading ? '⬡ Generating...' : actionResult}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}