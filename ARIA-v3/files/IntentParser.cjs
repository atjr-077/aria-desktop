'use strict';

const { listApps } = require('./AppRegistry.cjs');

// ── Regex rules (fast, no AI needed) ──────────────────────────────────────────

const RULES = [
  {
    action: 'open_app',
    patterns: [
      /^(?:open|launch|start|run|bring up)\s+(.+)/i,
    ],
    extract: (m) => ({ target: m[1].trim() }),
  },
  {
    action: 'open_url',
    patterns: [
      /(?:go to|navigate to|open)\s+(https?:\/\/[^\s]+)/i,
      /(?:go to|open|visit)\s+([\w-]+\.(?:com|org|io|net|dev|app|co)[^\s]*)/i,
    ],
    extract: (m) => ({
      target: m[1].startsWith('http') ? m[1] : `https://${m[1]}`,
    }),
  },
  {
    action: 'web_search',
    patterns: [
      /(?:search for|google|look up|find|search)\s+(.+)/i,
      /(.+)\s+on google/i,
    ],
    extract: (m) => ({ target: m[1].trim() }),
  },
  {
    action: 'play_media',
    patterns: [
      /(?:play|search for)\s+(.+?)\s+on youtube/i,
      /youtube\s+(.+)/i,
    ],
    extract: (m) => ({ target: m[1].trim(), platform: 'youtube' }),
  },
  {
    action: 'open_url',
    patterns: [
      /open\s+(gmail|youtube|maps|drive|docs|sheets|meet)/i,
    ],
    extract: (m) => {
      const map = {
        gmail: 'https://mail.google.com',
        youtube: 'https://youtube.com',
        maps: 'https://maps.google.com',
        drive: 'https://drive.google.com',
        docs: 'https://docs.google.com',
        sheets: 'https://sheets.google.com',
        meet: 'https://meet.google.com',
      };
      return { target: map[m[1].toLowerCase()] || `https://${m[1]}.google.com` };
    },
  },
  {
    action: 'set_reminder',
    patterns: [
      /remind me (?:in\s+)?(\d+)\s*(minute|min|hour|hr|second|sec)s?\s+(?:to\s+)?(.+)/i,
      /set (?:a\s+)?(?:reminder|timer) (?:for\s+)?(\d+)\s*(minute|min|hour|hr|second|sec)s?(?:\s+to\s+(.+))?/i,
    ],
    extract: (m) => {
      const amount = parseInt(m[1], 10);
      const unit = m[2].toLowerCase();
      const message = m[3] ? m[3].trim() : 'Timer done!';
      const multiplier = unit.startsWith('hour') || unit === 'hr' ? 3600000
        : unit.startsWith('sec') ? 1000
        : 60000;
      return { target: message, delay: amount * multiplier };
    },
  },
  {
    action: 'set_reminder',
    patterns: [
      /remind me at (\d{1,2}):(\d{2})\s*(am|pm)?\s+(?:to\s+)?(.+)/i,
    ],
    extract: (m) => {
      let hours = parseInt(m[1], 10);
      const minutes = parseInt(m[2], 10);
      const meridiem = m[3] ? m[3].toLowerCase() : null;
      if (meridiem === 'pm' && hours < 12) hours += 12;
      if (meridiem === 'am' && hours === 12) hours = 0;
      const now = new Date();
      const fire = new Date();
      fire.setHours(hours, minutes, 0, 0);
      if (fire <= now) fire.setDate(fire.getDate() + 1);
      return { target: m[4].trim(), delay: fire.getTime() - now.getTime() };
    },
  },
  {
    action: 'create_file',
    patterns: [
      /create (?:a\s+)?(?:pdf|PDF)\s+(?:about|on|for)?\s*(.+)/i,
      /make (?:a\s+)?(?:pdf|PDF)\s+(?:about|on|for)?\s*(.+)/i,
      /generate (?:a\s+)?(?:pdf|PDF)\s+(?:about|on|for)?\s*(.+)/i,
    ],
    extract: (m) => ({ target: m[1].trim(), fileType: 'pdf' }),
  },
  {
    action: 'create_file',
    patterns: [
      /create (?:a\s+)?(?:text file|txt|note|file)\s+(?:called|named|about)?\s*(.+)/i,
      /write (?:a\s+)?(?:note|file)\s+(?:about|called|named)?\s*(.+)/i,
      /save (?:a\s+)?(?:note|file)\s+(?:about|called|named)?\s*(.+)/i,
    ],
    extract: (m) => ({ target: m[1].trim(), fileType: 'txt' }),
  },
  {
    action: 'open_folder',
    patterns: [
      /open\s+(?:my\s+)?(downloads|desktop|documents|pictures|music|videos)\s*(?:folder)?/i,
    ],
    extract: (m) => ({ target: m[1].toLowerCase() }),
  },
  {
    action: 'system_action',
    patterns: [
      /(?:set\s+)?volume\s+(?:to\s+)?(\d+)\s*%?/i,
    ],
    extract: (m) => ({ target: 'volume', value: parseInt(m[1], 10) }),
  },
  {
    action: 'system_action',
    patterns: [/\b(mute|unmute)\b/i],
    extract: (m) => ({ target: m[1].toLowerCase() }),
  },
  {
    action: 'system_action',
    patterns: [/take (?:a\s+)?screenshot/i, /screenshot/i],
    extract: () => ({ target: 'screenshot' }),
  },
  {
    action: 'system_action',
    patterns: [/lock (?:the\s+)?(?:computer|screen|pc|workstation)/i],
    extract: () => ({ target: 'lock' }),
  },
  {
    action: 'system_action',
    patterns: [/empty (?:the\s+)?recycle ?bin/i],
    extract: () => ({ target: 'recycle_bin' }),
  },
  {
    action: 'system_action',
    patterns: [/what(?:'s| is) (?:the\s+)?(?:time|date|day)/i],
    extract: (m) => ({ target: m[0].includes('date') || m[0].includes('day') ? 'date' : 'time' }),
  },
  {
    action: 'clipboard',
    patterns: [
      /copy\s+(.+?)\s+to (?:the\s+)?clipboard/i,
      /put\s+(.+?)\s+(?:in|into|on) (?:the\s+)?clipboard/i,
    ],
    extract: (m) => ({ target: 'write', content: m[1].trim() }),
  },
  {
    action: 'clipboard',
    patterns: [
      /what(?:'s| is) in (?:my\s+)?clipboard/i,
      /(?:show|read|get) (?:my\s+)?clipboard/i,
    ],
    extract: () => ({ target: 'read' }),
  },
  {
    action: 'research',
    patterns: [
      /research\s+(.+)/i,
      /find (?:information|info)\s+(?:about|on)\s+(.+)/i,
      /tell me (?:about|everything about)\s+(.+)/i,
    ],
    extract: (m) => ({ target: m[1].trim() }),
  },
];

// ── IntentParser class ─────────────────────────────────────────────────────────

class IntentParser {
  /**
   * Parse a raw user string into a structured intent object.
   * @param {string} rawInput
   * @returns {object} intent
   */
  parse(rawInput) {
    const text = rawInput.trim();

    for (const rule of RULES) {
      for (const pattern of rule.patterns) {
        const match = text.match(pattern);
        if (match) {
          const extracted = rule.extract(match);
          return {
            action: rule.action,
            target: extracted.target || text,
            content: extracted.content || '',
            delay: extracted.delay || 0,
            fileType: extracted.fileType || null,
            platform: extracted.platform || null,
            value: extracted.value !== undefined ? extracted.value : null,
            confidence: 0.95,
            rawInput: text,
          };
        }
      }
    }

    // Fallback: check if it looks like a known app name
    const lower = text.toLowerCase().replace(/^(?:open|launch|start)\s+/, '');
    const knownApps = listApps();
    if (knownApps.includes(lower)) {
      return {
        action: 'open_app',
        target: lower,
        content: '',
        delay: 0,
        fileType: null,
        platform: null,
        value: null,
        confidence: 0.85,
        rawInput: text,
      };
    }

    // Unknown intent
    return {
      action: 'unknown',
      target: text,
      content: '',
      delay: 0,
      fileType: null,
      platform: null,
      value: null,
      confidence: 0,
      rawInput: text,
    };
  }

  /**
   * Quick check: does this text look like a direct command vs a chat message?
   * Used by the chat handler to decide whether to run automation first.
   */
  isLikelyCommand(text) {
    const intent = this.parse(text);
    return intent.confidence >= 0.8;
  }
}

module.exports = new IntentParser();
