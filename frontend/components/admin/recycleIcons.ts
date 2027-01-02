import type { RecycleTable } from '@common/models/recycleBin'
import {
  Activity,
  Calendar,
  Columns2,
  Layers,
  Map,
  Network,
  Swords,
  Timer,
  Trophy,
  User,
  UserCheck,
  UserRound,
  Users,
  Webhook,
  type LucideIcon,
} from 'lucide-react'

export const recycleIcons: Record<
  RecycleTable,
  { Icon: LucideIcon; label: string }
> = {
  users: { Icon: User, label: 'Spiller' },
  tracks: { Icon: Map, label: 'Bane' },
  sessions: { Icon: Calendar, label: 'Session' },
  timeEntries: { Icon: Timer, label: 'Rundetid' },
  matches: { Icon: Swords, label: 'Match' },
  sessionSignups: { Icon: UserCheck, label: 'Påmelding' },
  tournaments: { Icon: Trophy, label: 'Turnering' },
  tournamentStages: { Icon: Layers, label: 'Runde' },
  tournamentGroups: { Icon: Users, label: 'Gruppe' },
  tournamentPlayers: { Icon: UserRound, label: 'Deltaker' },
  tournamentMatches: { Icon: Network, label: 'Turneringsmatch' },
  tournamentMatchSlots: { Icon: Columns2, label: 'Plass' },
  webhookCaptures: { Icon: Webhook, label: 'Opptak' },
  webhookEvents: { Icon: Activity, label: 'Hendelse' },
}
