import { checkSessionLog, SessionId, type SessionEvent } from '@deepseek-ai/dsh-session'
import { ArraySessionData, type SessionDataService } from '@deepseek-ai/dsh-session-data'
import { Session } from '@deepseek-ai/dsh-session-store'

// Detached record tests never open or fork persisted Sessions.
export function testSession(id: string, seed?: readonly SessionEvent[]) {
  const log = checkSessionLog(SessionId(id), undefined, seed, undefined, 'snapshot')
  const data = new ArraySessionData(log, {} as SessionDataService)
  return Session.fromData(data, { mode: seed ? 'restore' : 'create' })
}
