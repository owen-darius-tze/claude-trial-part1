import { handleChat } from '../../server/chat-handler'

export default async function handler(req: Request): Promise<Response> {
  return handleChat(req)
}

export const config = {
  path: '/api/chat',
}
