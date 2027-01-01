// Bundle only the stateless opener, not the host's version-specific Cordis runtime.
import { openNativeTextFile as openText } from '@deepseek-ai/dsh-native-command'

export function openNativeTextFile(path: string, signal: AbortSignal): Promise<void> {
  return openText(path, signal)
}
