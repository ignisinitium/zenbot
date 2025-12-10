import client from './client'

export async function getOverview() {
  const response = await client.get('/dashboard/overview')
  return response.data
}

export async function getPerformance(days = 30) {
  const response = await client.get('/dashboard/performance', {
    params: { days }
  })
  return response.data
}

export async function getRecentTrades(limit = 20) {
  const response = await client.get('/dashboard/recent-trades', {
    params: { limit }
  })
  return response.data
}

export async function getStrategies() {
  const response = await client.get('/dashboard/strategies')
  return response.data
}
