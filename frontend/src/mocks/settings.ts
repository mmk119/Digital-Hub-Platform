// The fake Settings row min_attendance_rate; a test can change it to check every page reads it
const DEFAULT_MIN_RATE = 80
let minRate = DEFAULT_MIN_RATE

export function mockMinRate(): number {
  return minRate
}

export function setMockMinRate(value: number) {
  minRate = value
}

export function resetMockSettings() {
  minRate = DEFAULT_MIN_RATE
}
