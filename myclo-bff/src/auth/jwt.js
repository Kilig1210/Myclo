import jwt from 'jsonwebtoken'

/**
 * @param {import('express').Request} req
 * @returns {string | null}
 */
export function getBearerToken(req) {
  const header = req.headers.authorization
  if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return null
  }
  return header.slice(7).trim() || null
}

/**
 * Verifies a Supabase-issued JWT (HS256) and returns the user id (sub).
 * @param {string} token
 * @param {string} secret
 * @returns {string}
 */
export function verifyUserIdFromJwt(token, secret) {
  if (!secret) {
    throw new Error('SUPABASE_JWT_SECRET is not configured')
  }
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] })
  if (!payload || typeof payload.sub !== 'string') {
    throw new Error('Invalid token')
  }
  return payload.sub
}
