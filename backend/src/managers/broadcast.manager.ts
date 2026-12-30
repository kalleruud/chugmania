import loc from '@common/locale/locales'
import type { BroadcastTiming } from '@common/models/broadcast'
import TrackSource from '../../database/sources/track.source'
import AuthManager from './auth.manager'
import { getBroadcastTiming, type BroadcastEntry } from './broadcast.timing'
import MatchManager from './match.manager'
import { validated } from './validated'
import WebhookManager from './webhook.manager'

export default class BroadcastManager {
  static onGetMatchBroadcast = validated(
    'get_match_broadcast',
    async (socket, request) => {
      await AuthManager.checkAuth(socket, undefined, true)
      const match = MatchManager.findVisible(request.id)
      if (!match) throw new Error(loc.no.error.messages.not_in_db(request.id))
      const timing = BroadcastManager.getTiming(match, [
        match.user1ChugDurationMs,
        match.user2ChugDurationMs,
      ])
      return { success: true, match, ...timing }
    }
  )

  private static getTiming(
    entry: BroadcastEntry,
    storedChugs: (number | null)[]
  ): BroadcastTiming {
    return getBroadcastTiming(entry, {
      received: entry.webhookCapture
        ? WebhookManager.getReceivedEvents(entry.webhookCapture)
        : [],
      track: entry.track ? TrackSource.findById(entry.track) : undefined,
      storedChugs,
    })
  }
}
