/**
 * Bot Worker Process
 *
 * This script runs as a child process for each trading bot.
 * It wraps the Zenbot trade functionality and communicates
 * with the parent process via IPC.
 */

const path = require('path')

// Parse bot configuration from environment
const botId = process.env.BOT_ID
const userId = process.env.USER_ID
const botConfig = JSON.parse(process.env.BOT_CONFIG || '{}')

// Send message to parent process
function sendMessage(type, data) {
  if (process.send) {
    process.send({ type, data })
  }
}

// Handle shutdown signal from parent
process.on('message', (message) => {
  if (message.action === 'shutdown') {
    console.log('Bot worker received shutdown signal')
    gracefulShutdown()
  }
})

// Handle process signals
process.on('SIGTERM', gracefulShutdown)
process.on('SIGINT', gracefulShutdown)

let isShuttingDown = false
let engine = null

async function gracefulShutdown() {
  if (isShuttingDown) return
  isShuttingDown = true

  console.log('Bot worker shutting down...')
  sendMessage('status', 'stopping')

  if (engine && engine.exit) {
    engine.exit(() => {
      console.log('Bot engine stopped')
      process.exit(0)
    })

    // Force exit after timeout
    setTimeout(() => {
      console.log('Force exit after timeout')
      process.exit(0)
    }, 5000)
  } else {
    process.exit(0)
  }
}

// Main bot execution
async function runBot() {
  try {
    sendMessage('status', 'starting')

    // Load Zenbot boot
    const boot = require(path.resolve(__dirname, '../../boot.js'))

    boot(async (err, zenbot) => {
      if (err) {
        sendMessage('error', err.message)
        process.exit(1)
        return
      }

      // Build options for the engine
      const tb = require('timebucket')
      const objectifySelector = require(path.resolve(__dirname, '../../lib/objectify-selector'))
      const engineFactory = require(path.resolve(__dirname, '../../lib/engine'))

      const s = {
        options: {
          selector: objectifySelector(botConfig.selector),
          strategy: botConfig.strategy || 'trend_ema',
          mode: botConfig.mode === 'live' ? 'live' : 'paper',
          paper: botConfig.mode === 'paper',
          ...botConfig.options
        }
      }

      // Set paper trading balance if applicable
      if (botConfig.mode === 'paper' && botConfig.paperBalance) {
        s.options.currency_capital = botConfig.paperBalance.currency_capital || 1000
        s.options.asset_capital = botConfig.paperBalance.asset_capital || 0
      }

      // Set user and bot IDs for data isolation
      s.options.user_id = userId
      s.options.bot_id = botId

      // Initialize engine
      try {
        engine = engineFactory(s, zenbot.conf)
      } catch (engineErr) {
        sendMessage('error', `Engine initialization failed: ${engineErr.message}`)
        process.exit(1)
        return
      }

      sendMessage('status', 'running')

      // Set up stats reporting interval
      const statsInterval = setInterval(() => {
        if (s.period && s.balance) {
          const stats = {
            profit: s.stats?.profit || '0.00%',
            balance: {
              currency: s.balance.currency,
              asset: s.balance.asset
            },
            trades: s.my_trades?.length || 0,
            lastPrice: s.period?.close
          }
          sendMessage('stats', stats)
        }
      }, 10000) // Report stats every 10 seconds

      // Handle trade events
      zenbot.conf.eventBus.on('trade', (trade) => {
        // Existing Zenbot trade handling continues
      })

      // Handle order execution events
      zenbot.conf.eventBus.on('orderExecuted', (order) => {
        sendMessage('trade', {
          type: order.type,
          price: order.price,
          size: order.size,
          time: order.time
        })
      })

      // Clean up on exit
      process.on('exit', () => {
        clearInterval(statsInterval)
      })

      // Start processing trades
      // The engine is event-driven, so we just need to keep the process alive
      console.log(`Bot started: ${botConfig.selector} with strategy ${botConfig.strategy}`)

    })

  } catch (err) {
    console.error('Bot worker error:', err)
    sendMessage('error', err.message)
    process.exit(1)
  }
}

// Start the bot
runBot()
