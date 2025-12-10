const { ObjectId } = require('mongodb')
const { getDb } = require('../config/database')
const { encryptApiKeys, decryptApiKeys, maskString } = require('../services/encryption-service')

const COLLECTION = 'api_keys'

class ApiKey {
  constructor(data) {
    this._id = data._id
    this.user_id = data.user_id
    this.exchange = data.exchange || 'gdax'
    this.name = data.name
    this.encryptedKey = data.encryptedKey
    this.encryptedSecret = data.encryptedSecret
    this.encryptedPassphrase = data.encryptedPassphrase
    this.keyIv = data.keyIv
    this.keyAuthTag = data.keyAuthTag
    this.secretIv = data.secretIv
    this.secretAuthTag = data.secretAuthTag
    this.passphraseIv = data.passphraseIv
    this.passphraseAuthTag = data.passphraseAuthTag
    this.sandbox = data.sandbox || false
    this.isActive = data.isActive !== false
    this.createdAt = data.createdAt || new Date()
    this.updatedAt = data.updatedAt || new Date()
    this.lastUsedAt = data.lastUsedAt
  }

  static getCollection() {
    return getDb().collection(COLLECTION)
  }

  /**
   * Create a new API key (encrypted)
   */
  static async create(userId, data) {
    const collection = this.getCollection()

    // Encrypt the credentials
    const encrypted = encryptApiKeys({
      key: data.key,
      secret: data.secret,
      passphrase: data.passphrase
    })

    const apiKey = new ApiKey({
      user_id: new ObjectId(userId),
      exchange: data.exchange || 'gdax',
      name: data.name,
      ...encrypted,
      sandbox: data.sandbox || false,
      createdAt: new Date(),
      updatedAt: new Date()
    })

    const result = await collection.insertOne(apiKey.toObject())
    apiKey._id = result.insertedId

    return apiKey
  }

  /**
   * Find API key by ID
   */
  static async findById(id) {
    const collection = this.getCollection()
    const data = await collection.findOne({ _id: new ObjectId(id) })
    return data ? new ApiKey(data) : null
  }

  /**
   * Find API key by ID and user (ensures ownership)
   */
  static async findByIdAndUser(id, userId) {
    const collection = this.getCollection()
    const data = await collection.findOne({
      _id: new ObjectId(id),
      user_id: new ObjectId(userId)
    })
    return data ? new ApiKey(data) : null
  }

  /**
   * Find all API keys for a user
   */
  static async findByUser(userId) {
    const collection = this.getCollection()
    const data = await collection.find({ user_id: new ObjectId(userId) }).toArray()
    return data.map(d => new ApiKey(d))
  }

  /**
   * Update API key
   */
  async update(data) {
    const collection = ApiKey.getCollection()
    const updateData = {
      updatedAt: new Date()
    }

    // Update name if provided
    if (data.name !== undefined) {
      updateData.name = data.name
      this.name = data.name
    }

    // Update sandbox if provided
    if (data.sandbox !== undefined) {
      updateData.sandbox = data.sandbox
      this.sandbox = data.sandbox
    }

    // Update isActive if provided
    if (data.isActive !== undefined) {
      updateData.isActive = data.isActive
      this.isActive = data.isActive
    }

    // Re-encrypt credentials if provided
    if (data.key && data.secret && data.passphrase) {
      const encrypted = encryptApiKeys({
        key: data.key,
        secret: data.secret,
        passphrase: data.passphrase
      })
      Object.assign(updateData, encrypted)
      Object.assign(this, encrypted)
    }

    this.updatedAt = updateData.updatedAt

    await collection.updateOne(
      { _id: this._id },
      { $set: updateData }
    )

    return this
  }

  /**
   * Update last used timestamp
   */
  async markUsed() {
    this.lastUsedAt = new Date()
    await ApiKey.getCollection().updateOne(
      { _id: this._id },
      { $set: { lastUsedAt: this.lastUsedAt } }
    )
  }

  /**
   * Delete API key
   */
  async delete() {
    // Check if any bots are using this key
    const db = getDb()
    const botUsingKey = await db.collection('bots').findOne({
      api_key_id: this._id,
      status: 'running'
    })

    if (botUsingKey) {
      const error = new Error('Cannot delete API key while a bot is using it')
      error.code = 'KEY_IN_USE'
      throw error
    }

    await ApiKey.getCollection().deleteOne({ _id: this._id })
  }

  /**
   * Get decrypted credentials
   * WARNING: Only call this when actually needed (e.g., starting a bot)
   */
  getDecryptedCredentials() {
    return decryptApiKeys(this)
  }

  /**
   * Convert to plain object (for MongoDB operations)
   */
  toObject() {
    return {
      user_id: this.user_id,
      exchange: this.exchange,
      name: this.name,
      encryptedKey: this.encryptedKey,
      encryptedSecret: this.encryptedSecret,
      encryptedPassphrase: this.encryptedPassphrase,
      keyIv: this.keyIv,
      keyAuthTag: this.keyAuthTag,
      secretIv: this.secretIv,
      secretAuthTag: this.secretAuthTag,
      passphraseIv: this.passphraseIv,
      passphraseAuthTag: this.passphraseAuthTag,
      sandbox: this.sandbox,
      isActive: this.isActive,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      lastUsedAt: this.lastUsedAt
    }
  }

  /**
   * Convert to JSON (excludes encrypted data, shows masked key)
   */
  toJSON() {
    // Decrypt just to get masked version of the key
    let keyMasked = '****'
    try {
      const decrypted = this.getDecryptedCredentials()
      keyMasked = maskString(decrypted.key)
    } catch (e) {
      // If decryption fails, just show masked
    }

    return {
      id: this._id.toString(),
      exchange: this.exchange,
      name: this.name,
      keyMasked,
      sandbox: this.sandbox,
      isActive: this.isActive,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      lastUsedAt: this.lastUsedAt
    }
  }
}

module.exports = ApiKey
