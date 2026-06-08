'use strict'
const mammoth = require('mammoth')
async function parseDOCX(buffer) {
  const result = await mammoth.extractRawText({ buffer })
  return result.value
}
module.exports = { parseDOCX }
