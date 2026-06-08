'use strict'

/**
 * @typedef {'groq' | 'ollama' | 'openai' | 'anthropic'} AIProviderName
 */

/**
 * @typedef {Object} AIMessage
 * @property {'system'|'user'|'assistant'} role
 * @property {string|Array} [content]
 */

/**
 * @typedef {Object} AIRequestOptions
 * @property {string} [model]
 * @property {number} [temperature]
 * @property {number} [maxTokens]
 * @property {boolean} [stream]
 */

/**
 * @typedef {Object} AIResponse
 * @property {string} content
 * @property {AIProviderName} provider
 * @property {string} model
 * @property {number} [tokensUsed]
 * @property {number} durationMs
 */

/**
 * @typedef {Object} AIStreamChunk
 * @property {string} delta
 * @property {boolean} done
 */

/**
 * @typedef {Object} ConversationMessage
 * @property {string} id
 * @property {'user'|'assistant'|'system'} role
 * @property {string} content
 * @property {number} timestamp
 * @property {string} [provider]
 * @property {string} [model]
 * @property {FileAttachment[]} [attachments]
 */

/**
 * @typedef {Object} FileAttachment
 * @property {string} id
 * @property {string} name
 * @property {string} type
 * @property {string} [extractedText]
 * @property {number} size
 */

/**
 * @typedef {Object} Conversation
 * @property {string} id
 * @property {string} title
 * @property {number} createdAt
 * @property {number} updatedAt
 * @property {ConversationMessage[]} messages
 * @property {string[]} [tags]
 */

/**
 * @typedef {Object} MemoryEntry
 * @property {string} id
 * @property {'preference'|'project'|'goal'|'fact'|'technology'} category
 * @property {string} content
 * @property {string[]} keywords
 * @property {number} importance
 * @property {number} createdAt
 * @property {number} lastAccessedAt
 * @property {number} accessCount
 */

/**
 * @typedef {Object} AppContext
 * @property {string|null} activeApplication
 * @property {string|null} clipboardContent
 * @property {ConversationMessage[]} conversationHistory
 * @property {MemoryEntry[]} recentMemory
 * @property {Object|null} currentProject
 * @property {number} timestamp
 */

/**
 * @typedef {'pdf'|'docx'|'txt'|'csv'|'json'|'image'} SupportedFileType
 */

/**
 * @typedef {Object} ParsedFile
 * @property {string} id
 * @property {string} name
 * @property {SupportedFileType} type
 * @property {string} content
 * @property {Object} metadata
 * @property {number} sizeBytes
 * @property {number} parsedAt
 * @property {string} [error]
 */

module.exports = {}
