import assert from 'node:assert/strict'
import { withTransaction } from '../src/db/transaction'

export function traineeApi(baseUrl: string) {
  return async (method: string, path: string, user: number, expected: number, body?: object) => {
    const response = await fetch(baseUrl + '/api/trainees' + path, {
      method,
      headers: { 'X-Dev-User-Id': String(user), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const result = JSON.parse(await response.text())
    assert.equal(response.status, expected, method + ' ' + path + ' ' + response.status)
    return result
  }
}

// Only remove the temporary account created by this test.
export async function removeFixture(email: string) {
  assert.match(email, /^scrum28-[a-f0-9-]{36}@example\.test$/)
  await withTransaction(async (client) => {
    const result = await client.query(
      "SELECT UserID AS id FROM Users WHERE Email = $1 AND Role = 'Trainee' FOR UPDATE",
      [email],
    )
    const id = result.rows[0]?.id
    if (!id) return
    await client.query('DELETE FROM Enrollments WHERE TraineeID = $1', [id])
    await client.query('DELETE FROM TraineeProfiles WHERE UserID = $1', [id])
    await client.query('DELETE FROM Users WHERE UserID = $1 AND Email = $2', [id, email])
  })
}
