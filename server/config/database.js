const { MongoClient } = require('mongodb')

let client = null
let db = null

async function connect() {
  if (db) {
    return db
  }

  const connectionString = process.env.ZENBOT_MONGODB_CONNECTION_STRING || 'mongodb://localhost:27017/zenbot4'

  try {
    client = new MongoClient(connectionString)
    await client.connect()

    // Extract database name from connection string or use default
    const dbName = connectionString.includes('/')
      ? connectionString.split('/').pop().split('?')[0]
      : 'zenbot4'

    db = client.db(dbName)
    console.log('Connected to MongoDB:', dbName)

    // Create indexes for new collections
    await createIndexes()

    return db
  } catch (err) {
    console.error('MongoDB connection error:', err)
    throw err
  }
}

async function createIndexes() {
  // Users collection indexes
  await db.collection('users').createIndex({ email: 1 }, { unique: true })
  await db.collection('users').createIndex({ emailVerificationToken: 1 }, { sparse: true })
  await db.collection('users').createIndex({ passwordResetToken: 1 }, { sparse: true })

  // API keys collection indexes
  await db.collection('api_keys').createIndex({ user_id: 1 })
  await db.collection('api_keys').createIndex({ user_id: 1, exchange: 1 })

  // Bots collection indexes
  await db.collection('bots').createIndex({ user_id: 1 })
  await db.collection('bots').createIndex({ user_id: 1, status: 1 })
  await db.collection('bots').createIndex({ processId: 1 }, { sparse: true })

  console.log('Database indexes created')
}

function getDb() {
  if (!db) {
    throw new Error('Database not connected. Call connect() first.')
  }
  return db
}

function getClient() {
  return client
}

async function close() {
  if (client) {
    await client.close()
    client = null
    db = null
    console.log('MongoDB connection closed')
  }
}

module.exports = {
  connect,
  getDb,
  getClient,
  close
}
