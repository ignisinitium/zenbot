module.exports = {
  algorithm: 'aes-256-gcm',
  ivLength: 16,
  authTagLength: 16,

  getKey() {
    const key = process.env.ZENBOT_ENCRYPTION_KEY
    if (!key) {
      throw new Error('ZENBOT_ENCRYPTION_KEY environment variable is required')
    }
    if (key.length !== 64) {
      throw new Error('ZENBOT_ENCRYPTION_KEY must be a 64-character hex string (32 bytes)')
    }
    return Buffer.from(key, 'hex')
  }
}
