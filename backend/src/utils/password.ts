// Passwords: one bcrypt cost for every account, so a sign in with an unknown email takes as long
// as a wrong password, and nobody can tell from the time which emails exist.
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'

export const PASSWORD_HASH_COST = 12

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, PASSWORD_HASH_COST)
}

// Made once, on the first sign in, with the same cost as a real password
let unknownEmailHash: Promise<string> | undefined

// Compares with the account's hash, or with a hash of nothing when the email doesn't exist
export async function checkPassword(password: string, hash: string | undefined): Promise<boolean> {
  unknownEmailHash ??= hashPassword(randomUUID())
  const matches = await bcrypt.compare(password, hash ?? (await unknownEmailHash))
  return hash !== undefined && matches
}

// An older hash with a lower cost, ex: the seed accounts, is replaced after the next sign in
export function needsNewHash(hash: string): boolean {
  return bcrypt.getRounds(hash) < PASSWORD_HASH_COST
}
