import cookieParser from 'cookie-parser'
import cors from 'cors'
import express, { type Express } from 'express'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import { env } from './config/env'
import { pool } from './db/database'
import { openApiDocument } from './docs/openapi'
import { DEV_USER_HEADER } from './middleware/auth'
import { errorHandler } from './middleware/errorHandler'
import { notFound } from './middleware/notFound'
import { requestId } from './middleware/requestId'
import { routes } from './routes'

export const app: Express = express()

app.use(requestId)
app.disable('x-powered-by')
app.use(helmet())
app.use(
  cors({
    origin: env.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    // The dev user header is only accepted when .env allows it
    allowedHeaders: env.allowDevUserHeader ? ['Content-Type', DEV_USER_HEADER] : ['Content-Type'],
    // So the page can read the name of a downloaded file, ex: the Excel exports
    exposedHeaders: ['Content-Disposition'],
  }),
)
app.use(express.json({ limit: '50kb' }))
app.use(cookieParser())

app.get('/api/health', async (_req, res) => {
  const result = await pool.query<{ time: string }>(`SELECT NOW()::text AS "time"`)
  res.json({ status: 'ok', database: 'connected', time: result.rows[0].time })
})

// Swagger page with all the routes, and the raw JSON for tools like Postman
app.get('/api/docs.json', (_req, res) => {
  res.json(openApiDocument)
})
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument))

app.use('/api', routes)

app.use(notFound)
app.use(errorHandler)
