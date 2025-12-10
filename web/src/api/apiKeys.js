import client from './client'

export async function getApiKeys() {
  const response = await client.get('/api-keys')
  return response.data
}

export async function getApiKey(id) {
  const response = await client.get(`/api-keys/${id}`)
  return response.data
}

export async function createApiKey(data) {
  const response = await client.post('/api-keys', data)
  return response.data
}

export async function updateApiKey(id, data) {
  const response = await client.put(`/api-keys/${id}`, data)
  return response.data
}

export async function deleteApiKey(id) {
  const response = await client.delete(`/api-keys/${id}`)
  return response.data
}

export async function verifyApiKey(id) {
  const response = await client.post(`/api-keys/${id}/verify`)
  return response.data
}
