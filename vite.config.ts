import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  for (const key of ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL'] as const) {
    if (env[key] && !process.env[key]) {
      process.env[key] = env[key]
    }
  }

  const chatApiPlugin = (): Plugin => ({
    name: 'microfilm-chat-api',
    configureServer(server) {
      server.middlewares.use('/api/chat', async (req, res, next) => {
        if (req.method === 'GET') {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true, configured: true }))
          return
        }

        if (req.method !== 'POST') {
          res.writeHead(405, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }

        try {
          const url = `http://localhost${req.url}`
          const chunks: Buffer[] = []
          for await (const chunk of req) {
            chunks.push(Buffer.from(chunk))
          }
          const body = Buffer.concat(chunks)

          const request = new Request(url, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
            },
            body: body,
          })

          const controller = new AbortController()
          res.on('close', () => controller.abort())

          const serverModule = await server.ssrLoadModule('/server/chat-handler.ts')
          const handleChat = (serverModule as any).handleChat as (
            req: Request,
            signal?: AbortSignal,
          ) => Promise<Response>

          const chatResponse = await handleChat(request, controller.signal)

          res.writeHead(chatResponse.status, Object.fromEntries(chatResponse.headers.entries()))

          const reader = chatResponse.body?.getReader()
          if (!reader) {
            res.end(await chatResponse.text())
            return
          }

          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            res.write(value)
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unknown error'
          res.writeHead(500, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: `Provider error: ${message}` }))
        }
      })
    },
  })

  return {
    plugins: [react(), chatApiPlugin()],
  }
})
