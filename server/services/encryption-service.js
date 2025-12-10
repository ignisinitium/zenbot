const crypto = require('crypto')
const encryptionConfig = require('../config/encryption')

/**
 * Encrypts plaintext using AES-256-GCM
 * @param {string} plaintext - The text to encrypt
 * @returns {Object} - Object containing encrypted data, iv, and authTag
 */
function encrypt(plaintext) {
  const iv = crypto.randomBytes(encryptionConfig.ivLength)
  const key = encryptionConfig.getKey()

  const cipher = crypto.createCipheriv(encryptionConfig.algorithm, key, iv)

  let encrypted = cipher.update(plaintext, 'utf8', 'base64')
  encrypted += cipher.final('base64')

  const authTag = cipher.getAuthTag()

  return {
    encrypted,
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64')
  }
}

/**
 * Decrypts data encrypted with AES-256-GCM
 * @param {string} encrypted - Base64 encoded encrypted data
 * @param {string} ivBase64 - Base64 encoded initialization vector
 * @param {string} authTagBase64 - Base64 encoded authentication tag
 * @returns {string} - Decrypted plaintext
 */
function decrypt(encrypted, ivBase64, authTagBase64) {
  const iv = Buffer.from(ivBase64, 'base64')
  const authTag = Buffer.from(authTagBase64, 'base64')
  const key = encryptionConfig.getKey()

  const decipher = crypto.createDecipheriv(encryptionConfig.algorithm, key, iv)
  decipher.setAuthTag(authTag)

  let decrypted = decipher.update(encrypted, 'base64', 'utf8')
  decrypted += decipher.final('utf8')

  return decrypted
}

/**
 * Encrypts API key credentials
 * @param {Object} credentials - Object containing key, secret, passphrase
 * @returns {Object} - Object with encrypted values
 */
function encryptApiKeys(credentials) {
  const keyData = encrypt(credentials.key)
  const secretData = encrypt(credentials.secret)
  const passphraseData = encrypt(credentials.passphrase)

  return {
    encryptedKey: keyData.encrypted,
    encryptedSecret: secretData.encrypted,
    encryptedPassphrase: passphraseData.encrypted,
    // Store IV and authTag for each encrypted field
    keyIv: keyData.iv,
    keyAuthTag: keyData.authTag,
    secretIv: secretData.iv,
    secretAuthTag: secretData.authTag,
    passphraseIv: passphraseData.iv,
    passphraseAuthTag: passphraseData.authTag
  }
}

/**
 * Decrypts API key credentials
 * @param {Object} encryptedData - Object with encrypted values from database
 * @returns {Object} - Object containing decrypted key, secret, passphrase
 */
function decryptApiKeys(encryptedData) {
  return {
    key: decrypt(encryptedData.encryptedKey, encryptedData.keyIv, encryptedData.keyAuthTag),
    secret: decrypt(encryptedData.encryptedSecret, encryptedData.secretIv, encryptedData.secretAuthTag),
    passphrase: decrypt(encryptedData.encryptedPassphrase, encryptedData.passphraseIv, encryptedData.passphraseAuthTag)
  }
}

/**
 * Masks a string for display (shows first 4 and last 4 chars)
 * @param {string} str - String to mask
 * @returns {string} - Masked string
 */
function maskString(str) {
  if (!str || str.length <= 8) {
    return '****'
  }
  return str.substring(0, 4) + '****' + str.substring(str.length - 4)
}

module.exports = {
  encrypt,
  decrypt,
  encryptApiKeys,
  decryptApiKeys,
  maskString
}
