'use strict'
const Papa = require('papaparse')
function parseCSV(text) {
  const result = Papa.parse(text, { header: true })
  return JSON.stringify(result.data, null, 2)
}
module.exports = { parseCSV }
