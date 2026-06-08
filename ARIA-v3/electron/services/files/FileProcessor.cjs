'use strict'
const path = require('path')
const { v4: uuid } = require('uuid')
const { parsePDF }  = require('./parsers/PDFParser.cjs')
const { parseDOCX } = require('./parsers/DOCXParser.cjs')
const { parseCSV }  = require('./parsers/CSVParser.cjs')
const { parseJSON } = require('./parsers/JSONParser.cjs')
const { parseTXT }  = require('./parsers/TXTParser.cjs')
const { parseImage }= require('./parsers/ImageParser.cjs')
const { logger }    = require('../logging/Logger.cjs')

const EXT_MAP = {
  '.pdf': 'pdf', '.docx': 'docx', '.doc': 'docx',
  '.txt': 'txt', '.md': 'txt',
  '.csv': 'csv', '.json': 'json',
  '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.webp': 'image', '.gif': 'image',
}

class FileProcessor {
  async processBuffer(buffer, name) {
    const ext = path.extname(name).toLowerCase()
    const type = EXT_MAP[ext]
    if (!type) throw new Error(`Unsupported file type: ${ext}`)
    logger.info('FileProcessor', `Processing ${type}: ${name}`)
    const base = { id: uuid(), name, type, metadata: {}, sizeBytes: buffer.length, parsedAt: Date.now() }
    try {
      let content = ''
      switch (type) {
        case 'pdf':   content = await parsePDF(buffer); break
        case 'docx':  content = await parseDOCX(buffer); break
        case 'csv':   content = parseCSV(buffer.toString('utf-8')); break
        case 'json':  content = parseJSON(buffer.toString('utf-8')); break
        case 'txt':   content = parseTXT(buffer.toString('utf-8')); break
        case 'image': content = parseImage(buffer); break
      }
      return { ...base, content }
    } catch (err) {
      logger.error('FileProcessor', `Parse failed: ${name}`, err.message)
      return { ...base, content: '', error: String(err) }
    }
  }
}

const fileProcessor = new FileProcessor()
module.exports = { fileProcessor, FileProcessor }
