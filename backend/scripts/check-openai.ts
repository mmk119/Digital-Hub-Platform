// Checks that OPENAI_API_KEY and OPENAI_MODEL in .env work, with one tiny request.
// Run from the backend folder: npx tsx scripts/check-openai.ts (it never prints the key)

import dotenv from 'dotenv'

dotenv.config({ quiet: true })

const key = process.env.OPENAI_API_KEY ?? ''
const model = process.env.OPENAI_MODEL ?? ''

interface OpenAiAnswer {
  model?: string
  output?: { type: string; content?: { type: string; text?: string }[] }[]
  usage?: { input_tokens: number; output_tokens: number }
  error?: { message: string }
}

async function main(): Promise<void> {
  if (!key) {
    console.log('OPENAI_API_KEY is empty in backend/.env. Paste your key after the = sign.')
    process.exit(1)
  }

  if (!model) {
    console.log('OPENAI_MODEL is empty in backend/.env, ex: OPENAI_MODEL=gpt-6.1-terra')
    process.exit(1)
  }

  console.log(`Key found (${key.length} characters). Asking ${model}...`)
  const started = Date.now()

  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, input: 'Reply with exactly: Digital-Hub AI matching is ready.' }),
  })
  const body = (await response.json()) as OpenAiAnswer
  const seconds = ((Date.now() - started) / 1000).toFixed(1)

  if (!response.ok) {
    console.log(
      `Failed with ${response.status} after ${seconds}s: ${body.error?.message ?? 'no message'}`,
    )
    process.exit(1)
  }

  const text = body.output
    ?.filter((item) => item.type === 'message')
    .flatMap((item) => item.content ?? [])
    .find((part) => part.type === 'output_text')?.text

  console.log(`OK in ${seconds}s from ${body.model}: ${text ?? '(no text)'}`)
  console.log(`Tokens: ${body.usage?.input_tokens ?? 0} in, ${body.usage?.output_tokens ?? 0} out`)
}

main().catch((error: unknown) => {
  console.log(`Could not reach OpenAI: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
})
