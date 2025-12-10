import client from './client'

export async function getBots() {
  const response = await client.get('/bots')
  return response.data
}

export async function getBot(id) {
  const response = await client.get(`/bots/${id}`)
  return response.data
}

export async function createBot(data) {
  const response = await client.post('/bots', data)
  return response.data
}

export async function updateBot(id, data) {
  const response = await client.put(`/bots/${id}`, data)
  return response.data
}

export async function deleteBot(id) {
  const response = await client.delete(`/bots/${id}`)
  return response.data
}

export async function startBot(id) {
  const response = await client.post(`/bots/${id}/start`)
  return response.data
}

export async function stopBot(id) {
  const response = await client.post(`/bots/${id}/stop`)
  return response.data
}

export async function getBotTrades(id, limit = 100, skip = 0) {
  const response = await client.get(`/bots/${id}/trades`, {
    params: { limit, skip }
  })
  return response.data
}
