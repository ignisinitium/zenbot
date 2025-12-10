const bcrypt = require('bcrypt')
const crypto = require('crypto')
const { ObjectId } = require('mongodb')
const { getDb } = require('../config/database')

const SALT_ROUNDS = 12
const COLLECTION = 'users'

class User {
  constructor(data) {
    this._id = data._id
    this.email = data.email
    this.password = data.password
    this.name = data.name
    this.emailVerified = data.emailVerified || false
    this.emailVerificationToken = data.emailVerificationToken
    this.emailVerificationExpires = data.emailVerificationExpires
    this.passwordResetToken = data.passwordResetToken
    this.passwordResetExpires = data.passwordResetExpires
    this.status = data.status || 'active'
    this.createdAt = data.createdAt || new Date()
    this.updatedAt = data.updatedAt || new Date()
    this.lastLoginAt = data.lastLoginAt
    this.settings = data.settings || {
      defaultCurrency: 'USD',
      notifications: { email: true },
      timezone: 'UTC'
    }
  }

  static getCollection() {
    return getDb().collection(COLLECTION)
  }

  /**
   * Hash a password
   */
  static async hashPassword(password) {
    return bcrypt.hash(password, SALT_ROUNDS)
  }

  /**
   * Compare password with hash
   */
  async comparePassword(candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password)
  }

  /**
   * Create a new user
   */
  static async create(userData) {
    const collection = this.getCollection()

    // Check if email already exists
    const existing = await collection.findOne({ email: userData.email.toLowerCase() })
    if (existing) {
      const error = new Error('Email already registered')
      error.code = 'EMAIL_EXISTS'
      throw error
    }

    // Hash password
    const hashedPassword = await this.hashPassword(userData.password)

    const user = new User({
      email: userData.email.toLowerCase(),
      password: hashedPassword,
      name: userData.name,
      createdAt: new Date(),
      updatedAt: new Date()
    })

    const result = await collection.insertOne(user)
    user._id = result.insertedId

    return user
  }

  /**
   * Find user by ID
   */
  static async findById(id) {
    const collection = this.getCollection()
    const data = await collection.findOne({ _id: new ObjectId(id) })
    return data ? new User(data) : null
  }

  /**
   * Find user by email
   */
  static async findByEmail(email) {
    const collection = this.getCollection()
    const data = await collection.findOne({ email: email.toLowerCase() })
    return data ? new User(data) : null
  }

  /**
   * Find user by password reset token
   */
  static async findByPasswordResetToken(token) {
    const collection = this.getCollection()
    const data = await collection.findOne({
      passwordResetToken: token,
      passwordResetExpires: { $gt: new Date() }
    })
    return data ? new User(data) : null
  }

  /**
   * Update user
   */
  async save() {
    const collection = User.getCollection()
    this.updatedAt = new Date()

    await collection.updateOne(
      { _id: this._id },
      { $set: this.toObject() }
    )

    return this
  }

  /**
   * Update last login time
   */
  async updateLastLogin() {
    this.lastLoginAt = new Date()
    await this.save()
  }

  /**
   * Generate password reset token
   */
  async createPasswordResetToken() {
    const resetToken = crypto.randomBytes(32).toString('hex')
    this.passwordResetToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex')
    this.passwordResetExpires = new Date(Date.now() + 3600000) // 1 hour
    await this.save()
    return resetToken
  }

  /**
   * Reset password
   */
  async resetPassword(newPassword) {
    this.password = await User.hashPassword(newPassword)
    this.passwordResetToken = undefined
    this.passwordResetExpires = undefined
    await this.save()
  }

  /**
   * Change password (requires current password)
   */
  async changePassword(currentPassword, newPassword) {
    const isMatch = await this.comparePassword(currentPassword)
    if (!isMatch) {
      const error = new Error('Current password is incorrect')
      error.code = 'INVALID_PASSWORD'
      throw error
    }
    this.password = await User.hashPassword(newPassword)
    await this.save()
  }

  /**
   * Delete user and all associated data
   */
  async delete() {
    const db = getDb()

    // Delete user's API keys
    await db.collection('api_keys').deleteMany({ user_id: this._id })

    // Delete user's bots
    await db.collection('bots').deleteMany({ user_id: this._id })

    // Delete user's trades and sessions
    await db.collection('my_trades').deleteMany({ user_id: this._id })
    await db.collection('sessions').deleteMany({ user_id: this._id })

    // Delete user
    await User.getCollection().deleteOne({ _id: this._id })
  }

  /**
   * Convert to plain object (for MongoDB operations)
   */
  toObject() {
    return {
      email: this.email,
      password: this.password,
      name: this.name,
      emailVerified: this.emailVerified,
      emailVerificationToken: this.emailVerificationToken,
      emailVerificationExpires: this.emailVerificationExpires,
      passwordResetToken: this.passwordResetToken,
      passwordResetExpires: this.passwordResetExpires,
      status: this.status,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      lastLoginAt: this.lastLoginAt,
      settings: this.settings
    }
  }

  /**
   * Convert to JSON (excludes sensitive fields)
   */
  toJSON() {
    return {
      id: this._id.toString(),
      email: this.email,
      name: this.name,
      emailVerified: this.emailVerified,
      status: this.status,
      createdAt: this.createdAt,
      lastLoginAt: this.lastLoginAt,
      settings: this.settings
    }
  }
}

module.exports = User
