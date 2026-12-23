import { describe, expect, it } from 'vitest'
import { companyLine } from './types'

describe('companyLine', () => {
  it('says where the trainee works, worked or was refused', () => {
    expect(companyLine('Working', 'Olive Cloud')).toBe('Works at Olive Cloud')
    expect(companyLine('NotKept', 'Cedar Code Studio')).toBe('Not kept at Cedar Code Studio')
    expect(companyLine('Left', 'Phoenician Pay')).toBe('Left Phoenician Pay')
    expect(companyLine('NotAccepted', 'Phoenician Pay')).toBe('Not accepted by Phoenician Pay')
  })

  it('says nothing without a company, or for a status that has none', () => {
    expect(companyLine('Working', null)).toBeNull()
    expect(companyLine('Waiting', 'Olive Cloud')).toBeNull()
    expect(companyLine('NeverSent', null)).toBeNull()
  })
})
