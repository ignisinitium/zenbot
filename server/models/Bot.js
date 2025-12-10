const { ObjectId } = require('mongodb')
const { getDb } = require('../config/database')

const COLLECTION = 'bots'

const BOT_STATUSES = ['stopped', 'starting', 'running', 'stopping', 'error']
const BOT_MODES = ['live', 'paper']

class Bot {
  constructor(data) {
    this._id = data._id
    this.user_id = data.user_id
    this.api_key_id = data.api_key_id
    this.name = data.name
    this.selector = data.selector
    this.strategy = data.strategy || 'trend_ema'
    this.mode = data.mode || 'paper'
    this.status = data.status || 'stopped'
    this.processId = data.processId
    this.options = data.options || {}
    this.paperBalance = data.paperBalance || {
      currency_capital: 1000,
      asset_capital: 0
    }
    this.stats = data.stats || {}
    this.lastError = data.lastError
    this.startedAt = data.startedAt
    this.stoppedAt = data.stoppedAt
    this.createdAt = data.createdAt || new Date()
    this.updatedAt = data.updatedAt || new Date()
  }

  static getCollection() {
    return getDb().collection(COLLECTION)
  }

  /**
   * Create a new bot configuration
   */
  static async create(userId, data) {
    const collection = this.getCollection()

    const bot = new Bot({
      user_id: new ObjectId(userId),
      api_key_id: data.api_key_id ? new ObjectId(data.api_key_id) : null,
      name: data.name,
      selector: data.selector,
      strategy: data.strategy || 'trend_ema',
      mode: data.mode || 'paper',
      options: data.options || {},
      paperBalance: data.paperBalance || {
        currency_capital: 1000,
        asset_capital: 0
      },
      createdAt: new Date(),
      updatedAt: new Date()
    })

    const result = await collection.insertOne(bot.toObject())
    bot._id = result.insertedId

    return bot
  }

  /**
   * Find bot by ID
   */
  static async findById(id) {
    const collection = this.getCollection()
    const data = await collection.findOne({ _id: new ObjectId(id) })
    return data ? new Bot(data) : null
  }

  /**
   * Find bot by ID and user (ensures ownership)
   */
  static async findByIdAndUser(id, userId) {
    const collection = this.getCollection()
    const data = await collection.findOne({
      _id: new ObjectId(id),
      user_id: new ObjectId(userId)
    })
    return data ? new Bot(data) : null
  }

  /**
   * Find all bots for a user
   */
  static async findByUser(userId) {
    const collection = this.getCollection()
    const data = await collection.find({ user_id: new ObjectId(userId) }).toArray()
    return data.map(d => new Bot(d))
  }

  /**
   * Find all running bots
   */
  static async findRunning() {
    const collection = this.getCollection()
    const data = await collection.find({ status: 'running' }).toArray()
    return data.map(d => new Bot(d))
  }

  /**
   * Find running bots for a user
   */
  static async findRunningByUser(userId) {
    const collection = this.getCollection()
    const data = await collection.find({
      user_id: new ObjectId(userId),
      status: 'running'
    }).toArray()
    return data.map(d => new Bot(d))
  }

  /**
   * Update bot configuration
   */
  async update(data) {
    const collection = Bot.getCollection()
    const updateData = {
      updatedAt: new Date()
    }

    // Only allow updates when bot is stopped
    if (this.status === 'running') {
      const error = new Error('Cannot update bot configuration while running')
      error.code = 'BOT_RUNNING'
      throw error
    }

    const allowedFields = [
      'name', 'selector', 'strategy', 'mode', 'api_key_id',
      'options', 'paperBalance'
    ]

    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        if (field === 'api_key_id') {
          updateData[field] = data[field] ? new ObjectId(data[field]) : null
          this[field] = updateData[field]
        } else {
          updateData[field] = data[field]
          this[field] = data[field]
        }
      }
    }

    this.updatedAt = updateData.updatedAt

    await collection.updateOne(
      { _id: this._id },
      { $set: updateData }
    )

    return this
  }

  /**
   * Update bot status
   */
  async setStatus(status, processId = null, error = null) {
    if (!BOT_STATUSES.includes(status)) {
      throw new Error(`Invalid status: ${status}`)
    }

    const updateData = {
      status,
      updatedAt: new Date()
    }

    if (status === 'running') {
      updateData.processId = processId
      updateData.startedAt = new Date()
      updateData.lastError = null
    } else if (status === 'stopped' || status === 'error') {
      updateData.processId = null
      updateData.stoppedAt = new Date()
      if (error) {
        updateData.lastError = error
      }
    }

    Object.assign(this, updateData)

    await Bot.getCollection().updateOne(
      { _id: this._id },
      { $set: updateData }
    )

    return this
  }

  /**
   * Update bot stats
   */
  async updateStats(stats) {
    this.stats = stats
    this.updatedAt = new Date()

    await Bot.getCollection().updateOne(
      { _id: this._id },
      { $set: { stats: this.stats, updatedAt: this.updatedAt } }
    )

    return this
  }

  /**
   * Delete bot
   */
  async delete() {
    if (this.status === 'running') {
      const error = new Error('Cannot delete bot while running')
      error.code = 'BOT_RUNNING'
      throw error
    }

    // Delete associated data
    const db = getDb()
    await db.collection('sessions').deleteMany({ bot_id: this._id })
    await db.collection('my_trades').deleteMany({ bot_id: this._id })
    await db.collection('periods').deleteMany({ bot_id: this._id })

    await Bot.getCollection().deleteOne({ _id: this._id })
  }

  /**
   * Get trade history for this bot
   */
  async getTrades(limit = 100, skip = 0) {
    const db = getDb()
    return db.collection('my_trades')
      .find({ bot_id: this._id })
      .sort({ time: -1 })
      .skip(skip)
      .limit(limit)
      .toArray()
  }

  /**
   * Get latest session for this bot
   */
  async getLatestSession() {
    const db = getDb()
    return db.collection('sessions')
      .findOne({ bot_id: this._id }, { sort: { started: -1 } })
  }

  /**
   * Convert to plain object (for MongoDB operations)
   */
  toObject() {
    return {
      user_id: this.user_id,
      api_key_id: this.api_key_id,
      name: this.name,
      selector: this.selector,
      strategy: this.strategy,
      mode: this.mode,
      status: this.status,
      processId: this.processId,
      options: this.options,
      paperBalance: this.paperBalance,
      stats: this.stats,
      lastError: this.lastError,
      startedAt: this.startedAt,
      stoppedAt: this.stoppedAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    }
  }

  /**
   * Convert to JSON
   */
  toJSON() {
    return {
      id: this._id.toString(),
      apiKeyId: this.api_key_id ? this.api_key_id.toString() : null,
      name: this.name,
      selector: this.selector,
      strategy: this.strategy,
      mode: this.mode,
      status: this.status,
      processId: this.processId,
      options: this.options,
      paperBalance: this.paperBalance,
      stats: this.stats,
      lastError: this.lastError,
      startedAt: this.startedAt,
      stoppedAt: this.stoppedAt,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    }
  }
}

module.exports = Bot
