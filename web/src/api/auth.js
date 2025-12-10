import client from './client'

export async function login(email, password) {
  const response = await client.post('/auth/login', { email, password })
  return response.data
}

export async function register(email, password, name) {
  const response = await client.post('/auth/register', { email, password, name })
  return response.data
}

export async function logout(refreshToken) {
  await client.post('/auth/logout', { refreshToken })
}

export async function refreshToken(token) {
  const response = await client.post('/auth/refresh', { refreshToken: token })
  return response.data
}

export async function getMe() {
  const response = await client.get('/auth/me')
  return response.data
}

export async function updateProfile(data) {
  const response = await client.put('/auth/me', data)
  return response.data
}

export async function changePassword(currentPassword, newPassword) {
  const response = await client.put('/auth/me/password', {
    currentPassword,
    newPassword
  })
  return response.data
}

export async function forgotPassword(email) {
  const response = await client.post('/auth/forgot-password', { email })
  return response.data
}

export async function resetPassword(token, password) {
  const response = await client.post('/auth/reset-password', { token, password })
  return response.data
}
