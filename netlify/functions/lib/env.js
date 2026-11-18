const fs = require('fs')
const path = require('path')

let loaded = false

function loadLocalEnv() {
  if (loaded) return
  loaded = true

  const candidates = [
    path.join(__dirname, '../../../.env'),
    path.join(__dirname, '../../.env'),
    path.join(process.cwd(), '.env')
  ]

  for (const envPath of candidates) {
    try {
      if (!fs.existsSync(envPath)) continue
      const content = fs.readFileSync(envPath, 'utf8')
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith('#')) continue
        const match = trimmed.match(/^([^#=]+)=(.*)$/)
        if (!match) continue
        const key = match[1].trim()
        const value = match[2].trim().replace(/^["']|["']$/g, '')
        if (!process.env[key]) {
          process.env[key] = value
        }
      }
      break
    } catch (_) {
      // Ignore missing or unreadable local .env files
    }
  }
}

module.exports = { loadLocalEnv }

