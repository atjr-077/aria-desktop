'use strict'
function parseJSON(text) {
  try { return JSON.stringify(JSON.parse(text), null, 2) }
  catch { return text }
}
module.exports = { parseJSON }
