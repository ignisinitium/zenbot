const express = require('express')
const router = express.Router()
const { ObjectId } = require('mongodb')
const { getDb } = require('../config/database')
const Bot = require('../models/Bot')
const { authenticate } = require('../middleware/auth')

// All routes require authentication
router.use(authenticate)

/**
 * GET /api/v1/dashboard/overview
 * Get aggregate stats for all user's bots
 */
router.get('/overview', async (req, res, next) => {
  try {
    const db = getDb()
    const userId = new ObjectId(req.userId)

    // Get all bots
    const bots = await Bot.findByUser(req.userId)

    // Get running bots
    const runningBots = bots.filter(b => b.status === 'running')

    // Get aggregate trade stats
    const tradeStats = await db.collection('my_trades').aggregate([
      { $match: { user_id: userId } },
      {
        $group: {
          _id: null,
          totalTrades: { $sum: 1 },
          totalProfit: { $sum: '$profit' },
          avgProfit: { $avg: '$profit' }
        }
      }
    ]).toArray()

    // Get recent balance snapshot
    const latestBalance = await db.collection('balances')
      .findOne(
        { user_id: userId },
        { sort: { time: -1 } }
      )

    // Calculate aggregates from bot stats
    let totalProfit = 0
    let totalTrades = 0
    bots.forEach(bot => {
      if (bot.stats && bot.stats.profit) {
        const profitNum = parseFloat(bot.stats.profit.replace('%', '')) || 0
        totalProfit += profitNum
      }
      if (bot.stats && bot.stats.trades) {
        totalTrades += bot.stats.trades
      }
    })

    res.json({
      success: true,
      overview: {
        totalBots: bots.length,
        runningBots: runningBots.length,
        stoppedBots: bots.length - runningBots.length,
        totalTrades: tradeStats[0]?.totalTrades || totalTrades,
        totalProfit: tradeStats[0]?.totalProfit || totalProfit,
        latestBalance: latestBalance || null,
        bots: bots.map(b => ({
          id: b._id.toString(),
          name: b.name,
          selector: b.selector,
          strategy: b.strategy,
          mode: b.mode,
          status: b.status,
          stats: b.stats
        }))
      }
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/dashboard/performance
 * Get performance chart data
 */
router.get('/performance', async (req, res, next) => {
  try {
    const db = getDb()
    const userId = new ObjectId(req.userId)

    // Get time range from query params
    const days = parseInt(req.query.days) || 30
    const startDate = new Date()
    startDate.setDate(startDate.getDate() - days)

    // Get balance history
    const balanceHistory = await db.collection('balances')
      .find({
        user_id: userId,
        time: { $gte: startDate.getTime() }
      })
      .sort({ time: 1 })
      .toArray()

    // Get trades for the period
    const trades = await db.collection('my_trades')
      .find({
        user_id: userId,
        time: { $gte: startDate.getTime() }
      })
      .sort({ time: 1 })
      .toArray()

    res.json({
      success: true,
      performance: {
        balanceHistory: balanceHistory.map(b => ({
          time: b.time,
          consolidated: b.consolidated,
          currency: b.currency,
          asset: b.asset,
          price: b.price,
          profit: b.profit,
          buyHoldProfit: b.buy_hold_profit
        })),
        trades: trades.map(t => ({
          time: t.time,
          type: t.type,
          price: t.price,
          size: t.size,
          profit: t.profit
        })),
        period: {
          days,
          start: startDate.toISOString(),
          end: new Date().toISOString()
        }
      }
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/dashboard/recent-trades
 * Get recent trades across all bots
 */
router.get('/recent-trades', async (req, res, next) => {
  try {
    const db = getDb()
    const userId = new ObjectId(req.userId)

    const limit = Math.min(parseInt(req.query.limit) || 20, 100)

    const trades = await db.collection('my_trades')
      .find({ user_id: userId })
      .sort({ time: -1 })
      .limit(limit)
      .toArray()

    // Get bot names for the trades
    const botIds = [...new Set(trades.map(t => t.bot_id).filter(Boolean))]
    const bots = await db.collection('bots')
      .find({ _id: { $in: botIds } })
      .toArray()

    const botMap = new Map(bots.map(b => [b._id.toString(), b.name]))

    res.json({
      success: true,
      trades: trades.map(t => ({
        id: t._id.toString(),
        botId: t.bot_id?.toString(),
        botName: t.bot_id ? botMap.get(t.bot_id.toString()) : null,
        selector: t.selector,
        type: t.type,
        price: t.price,
        size: t.size,
        fee: t.fee,
        profit: t.profit,
        time: t.time
      }))
    })
  } catch (err) {
    next(err)
  }
})

/**
 * GET /api/v1/dashboard/strategies
 * Get available trading strategies
 */
router.get('/strategies', async (req, res, next) => {
  try {
    const fs = require('fs')
    const path = require('path')

    const strategiesDir = path.resolve(__dirname, '../../extensions/strategies')
    const strategies = []

    const dirs = fs.readdirSync(strategiesDir)
    for (const dir of dirs) {
      const strategyPath = path.join(strategiesDir, dir, 'strategy.js')
      if (fs.existsSync(strategyPath)) {
        try {
          const strategy = require(strategyPath)
          strategies.push({
            name: strategy.name || dir,
            description: strategy.description || 'No description'
          })
        } catch (e) {
          // Skip invalid strategies
        }
      }
    }

    res.json({
      success: true,
      strategies
    })
  } catch (err) {
    next(err)
  }
})

module.exports = router
