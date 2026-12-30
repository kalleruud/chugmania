import type { AchievementType } from '@common/models/achievement'
import type { ChugMode } from '@common/models/chugTime'
import type { EntryStatus } from '@common/models/entry'
import type { CsvTable } from '@common/models/importCsv'
import { MATCH_STAGE_CODES, type MatchStage } from '@common/models/match'
import type { GapType } from '@common/models/timeEntry'
import type { Game } from '@common/models/track'
import { getRandomItem } from '@common/utils/utils'
import type {
  SessionResponse,
  SessionStatus,
  TrackLevel,
  UserRole,
} from '../../backend/database/schema'

export type Localization = typeof no
export type Locale = 'no'

const matchStageCodes: Record<MatchStage, string> = MATCH_STAGE_CODES

const no = {
  chugmania: 'Chugmania',
  achievement: {
    title: 'Prestasjoner',
    earned: 'Låst opp',
    locked: 'Låst',
    status: 'Status',
    count: (earned: number, total: number) => `${earned} av ${total} låst opp`,
    unlocked: (name: string, achievement: string) =>
      `${name} låste opp ${achievement}!`,
    names: {
      noob: 'Noob',
      royal_world_champion: 'Royal World Champion',
      lance_stroll: 'Lance Stroll',
      hall_of_chug: 'Hall of Chug',
      world_champion: 'World Champion',
      kimi_chugonelli: 'Kimi Chugonelli',
      charles_lechug: 'Charles LeChug',
      fernando_chuglonso: 'Fernando Chuglonso',
      chug_norris: 'Chug Norris',
      max_chugstappen: 'Max Chugstappen',
      chugger: 'Chugger',
      chugster: 'Chugster',
      chugtender: 'Chugtender',
      chugmaniac: 'Chugmaniac',
    } satisfies Record<AchievementType, string>,
    descriptions: {
      noob: 'Har spilt færre enn 5 matcher',
      royal_world_champion: 'Har vunnet flest Chugmania World Championships',
      lance_stroll: 'Har dårligst vinn/tap-forhold',
      hall_of_chug: 'Har vunnet et Chugmania World Championship',
      world_champion: 'Vant siste Chugmania World Championship',
      kimi_chugonelli: 'Topp 5 på en bane med over 10 spillere',
      charles_lechug: 'Topp 3 på 2 baner med over 10 spillere',
      fernando_chuglonso: 'Topp 3 på 3 baner med over 10 spillere',
      chug_norris: 'Raskest på 3 baner med over 10 spillere',
      max_chugstappen: 'Raskest på alle baner med over 10 spillere',
      chugger: '20 fullførte resultater',
      chugster: '50 fullførte resultater',
      chugtender: '75 fullførte resultater',
      chugmaniac: '100 fullførte resultater',
    } satisfies Record<AchievementType, string>,
  },
  preview: {
    description: 'Rundetider, chugging og turneringer i Trackmania.',
    imageAlt: (title: string) => `${title} på Chugmania`,
    signups: (count: number) => `${count} påmeldt`,
    ranking: (ranking: number) => `#${ranking} på rankingen`,
    record: (time: string, holder: string) => `Rekord ${time} av ${holder}`,
    noRecord: 'Ingen tider ennå',
    drivers: (count: number) =>
      `${count} ${count === 1 ? 'spiller' : 'spillere'}`,
    author: (author: string) => `Laget av ${author}`,
    kind: {
      session: 'Session',
      track: 'Bane',
      user: 'Spiller',
    },
    game: {
      turbo: 'Trackmania Turbo',
      next: 'Trackmania',
    } as Record<Game, string>,
  },
  objectViewer: {
    yes: 'Ja',
    no: 'Nei',
    circular: 'Sirkulær referanse',
    fields: (count: number) => `${count} felt`,
    items: (count: number) => `${count} elementer`,
    copy: 'Kopier verdi',
    copied: 'Verdien er kopiert',
    copyFailed: 'Kunne ikke kopiere verdien',
    expand: 'Vis hele teksten',
  },
  version: {
    refresh: (version: string) => `Last inn siden på nytt for å få ${version}`,
    serverOutdated: (current: string, latest: string) =>
      `Serveren kjører ${current}, men ${latest} er ute. Den må oppdateres.`,
  },
  admin: {
    title: 'Admin',
    description: 'Det som skjer i admin panelet, blir i admin panelet.',
    dropFiles: 'Drop it like it hot',
    import: 'Importer',
    export: 'Eksporter',
    selectFiles: 'Velg filer',
    tableManagement: 'Tabeller',
    importExport: 'Import/eksport',
    recycleBin: {
      title: 'Papirkurv',
      empty: 'Papirkurven er tom',
      details: 'Vis detaljer',
      updated: 'Papirkurven er oppdatert',
      retry: 'Prøv igjen',
      deleted: 'Slettet',
      restore: 'Gjenopprett',
      delete: 'Slett permanent',
      deleteTitle: 'Slette permanent?',
      deleteDescription: (title: string) =>
        `«${title}» slettes for godt. Dette kan ikke angres.`,
      cancel: 'Avbryt',
      restored: 'Posten er gjenopprettet',
      removed: 'Posten er permanent slettet',
      missing: 'Fant ikke den slettede posten',
      inUse: 'Posten er i bruk. Slett avhengige poster først.',
      deletedParent: 'Gjenopprett tilknyttede poster først.',
    },
    exportRequest: {
      loading: 'Eksporterer...',
      success: 'Tabellen ble eksportert',
      error: (err: Error) => `Kunne ikke eksportere tabellen: ${err.message}`,
    },
    importRequest: {
      loading: 'Importer...',
      success: (file: string, created: number, updated: number) =>
        `Importerte filen '${file}', opprettet ${created} og oppdaterte ${updated}`,
      error: (err: Error) => `Kunne ikke importere tabellen: ${err.message}`,
    },
    tables: {
      tournaments: 'Turneringer',
      tournamentStages: 'Turneringsbaner',
      tournamentGroups: 'Grupper',
      tournamentPlayers: 'Turneringsdeltakere',
      tournamentMatches: 'Turneringsmatcher',
      tournamentMatchSlots: 'Matchplasser',
      sessionSignups: 'Sesssion Signups',
      sessionDateVotes: 'Datoavstemninger',
      sessions: 'Sessions',
      timeEntries: 'Rundetider',
      tracks: 'Baner',
      trackMetadata: 'Banekart',
      users: 'Spillere',
      matches: 'Matcher',
    } satisfies Record<CsvTable, string>,
  },
  apiTokens: {
    title: 'API-nøkler',
    description:
      'Nøkler lar plugins og kalendere handle på dine vegne. Del dem aldri med noen.',
    link: 'API-nøkler',
    create: 'Ny nøkkel',
    createTitle: 'Ny API-nøkkel',
    createDescription: 'Gi nøkkelen et navn du kjenner igjen senere.',
    name: 'Navn',
    namePlaceholder: 'Trackmania-plugin stue',
    expiry: 'Utløper',
    expiryDate: 'Dato',
    expiryNever: 'Aldri',
    submit: 'Opprett',
    mine: 'Mine',
    allUsers: 'Alle brukere',
    activeCount: 'aktive',
    copy: 'Kopier',
    close: 'Lukk',
    copied: 'Nøkkelen er kopiert',
    copyFailed: 'Kunne ikke kopiere nøkkelen',
    revoke: 'Trekk tilbake',
    remove: 'Slett',
    neverExpires: 'Utløper aldri',
    expires: (date: string) => `Utløper ${date}`,
    expired: 'Utløpt',
    neverUsed: 'Aldri brukt',
    lastUsed: (ago: string) => `Brukt ${ago}`,
    valueTitle: 'Din API-nøkkel',
    valueDescription: 'Kopier nøkkelen og lim den inn der den skal brukes.',
    valueWarning:
      'Ikke del nøkkelen. Den gir tilgang til kalenderen og lar andre sende inn resultater på dine vegne.',
    limitTitle: (max: number) => `Maks ${max} aktive nøkler`,
    limitDescription: (count: number) =>
      count > 1
        ? `Trekk tilbake ${count} nøkler for å lage en ny.`
        : 'Trekk tilbake en nøkkel for å lage en ny.',
    calendarCreated: 'Kalendernøkkel opprettet',
    revokedByAdmin: (name: string) =>
      `En administrator har trukket tilbake API-nøkkelen «${name}».`,
    createRequest: {
      loading: 'Oppretter nøkkel...',
      success: 'Nøkkelen er opprettet',
      error: (err: Error) => `Kunne ikke opprette nøkkelen: ${err.message}`,
    },
    revokeRequest: {
      loading: 'Trekker tilbake nøkkel...',
      success: 'Nøkkelen er trukket tilbake',
      error: (err: Error) =>
        `Kunne ikke trekke tilbake nøkkelen: ${err.message}`,
    },
    errors: {
      invalidName: 'Navnet må være mellom 1 og 64 tegn.',
      invalidExpiry: 'Utløpsdatoen må være frem i tid.',
      duplicateName: 'Du har allerede en aktiv nøkkel med dette navnet.',
      limitReached: (max: number) =>
        `Du kan ha maks ${max} aktive nøkler. Trekk tilbake en nøkkel først.`,
    },
  },
  user: {
    notLoggedIn: 'Du er ikke logget inn',
    deleted: 'Spilleren ble slettet',
    joined: 'Chugget siden',
    login: {
      title: 'Logg inn',
      description: 'Logg inn for å registrere tider og meld deg på sessions.',
      request: {
        loading: 'Logger inn...',
        success: 'Logget inn!',
        error: (e: Error) => `Innlogging feilet: ${e.message}`,
      },
    },
    register: {
      title: 'Registrer',
      description: 'Lag din egen Chugmania-bruker',
      notEnabled:
        'Brukerregistrering er skrudd av, spør administrator om å lage bruker for deg.',
      request: {
        loading: 'Registrerer...',
        success: 'Brukeren ble opprettet, prøv å logg inn!',
        error: (e: Error) => `Registrering feilet: ${e.message}`,
      },
    },
    logout: {
      title: 'Logg ut',
    },
    create: {
      title: 'Opprett spiller',
      description: 'Registrer en ny degenerate',
      request: {
        loading: 'Oppretter...',
        success: 'Spilleren ble opprettet!',
        error: (e: Error) => `Oppretting feilet: ${e.message}`,
      },
    },
    edit: {
      title: 'Rediger bruker',
      description: 'Gjør endringer til Chugmania brukeren.',
      request: {
        loading: 'Oppdaterer...',
        success: 'Brukeren ble endret!',
        error: (e: Error) => `Endring feilet: ${e.message}`,
      },
    },
    merge: {
      title: 'Slå sammen bruker',
      description: (name: string) =>
        `Flytt alt fra en duplikatbruker over til ${name}. Tomme felter fylles ut, og duplikatet slettes.`,
      placeholder: 'Velg duplikatbruker',
      button: 'Slå sammen',
      request: {
        loading: 'Slår sammen brukere...',
        success: 'Brukerne ble slått sammen!',
        error: (e: Error) => `Sammenslåing feilet: ${e.message}`,
      },
      error: {
        same_user: 'Du kan ikke slå sammen en bruker med seg selv.',
        shared_match: 'Brukerne har kjørt en match mot hverandre.',
        shared_tournament: 'Brukerne deltar i samme turnering.',
        shared_tie_breaker:
          'Brukerne har begge en tie-breaker på samme bane i samme session.',
      },
    },
    form: {
      email: 'E-post',
      firstName: 'Fornavn',
      lastName: 'Etternavn',
      shortName: 'Visningsnavn',
      password: 'Passord',
      oldPassword: 'Gammelt passord',
      newPassword: 'Nytt passord',
      role: 'Rolle',
      advanced: 'Avansert',
      createdAt: 'Opprettet dato',
    },
    role: {
      user: 'Spiller',
      moderator: 'Moderator',
      admin: 'Admin',
    } as Record<UserRole, string>,
  },
  session: {
    title: 'Sessions',
    description: 'Oversikt over kommende og tidligere sessions.',
    session: 'Session',
    past: 'Tidligere sessions',
    previous: 'Forrige session',
    all: 'Alle sessions',
    edit: 'Rediger session',
    delete: 'Slett session',
    deleted: 'Sesjonen ble slettet',
    location: 'Sted',
    date: 'Dato',
    time: 'Tid',
    participants: 'Deltakere',
    attendance: 'Påmelding',
    next: 'Neste session',
    form: {
      name: 'Navn',
      description: 'Beskrivelse',
      date: 'Dato og tid',
      location: 'Lokasjon',
      status: 'Status',
    },
    create: {
      title: 'Opprett session',
      description: 'Planlegg en ny sesh med degenerate decisions',
      request: {
        loading: 'Oppretter session...',
        success: 'Session opprettet',
        error: (err: Error) => `Feil ved opprettelse: ${err.message}`,
      },
    },
    editRequest: {
      loading: 'Rediger session...',
      success: 'Session endret',
      error: (err: Error) => `Feil ved endring: ${err.message}`,
    },
    statusOptions: {
      confirmed: 'Bekreftet',
      tentative: 'Ubekreftet',
      cancelled: 'Avlyst',
    } as Record<SessionStatus, string>,
    status: {
      past: 'Avsluttet',
      ongoing: 'Pågår',
      upcoming: 'Kommer',
    },
    datePoll: {
      title: 'Hvilke datoer kan du?',
      subtitle:
        'Velg alle datoer du har mulighet til å møte opp. Du blir automatisk påmeldt om en dato du velger blir valgt.',
      edit: 'Datoavstemning',
      description: 'Velg datoene spillerne kan stemme på.',
      choose: 'Velg og lukk',
      chooseHint:
        'Setter datoen, bekrefter sessionen og gjør stemmene om til svar.',
      reopen: 'Gjenåpne avstemning',
      saveRequest: {
        loading: 'Lagrer datoavstemning...',
        success: 'Datoavstemning lagret',
        error: (err: Error) =>
          `Kunne ikke lagre datoavstemning: ${err.message}`,
      },
      reopenRequest: {
        loading: 'Gjenåpner avstemning...',
        success: 'Avstemningen er åpen igjen',
        error: (err: Error) => `Kunne ikke gjenåpne avstemning: ${err.message}`,
      },
      chooseRequest: {
        loading: 'Velger dato...',
        success: 'Dato valgt',
        error: (err: Error) => `Kunne ikke velge dato: ${err.message}`,
      },
      choosePlaceholder: 'Velg dato',
      pendingDate: 'Dato ikke bestemt',
      pendingError: 'Datoen er ikke bestemt ennå',
      invalidPoll: 'En session uten dato må være ubekreftet',
      clearDate: 'Fjern dato',
      warning:
        'Datoen nullstilles og alle svar settes til «Skal kanskje» til en dato er valgt.',
      canAttend: 'Kan',
      cannotAttend: 'Kan ikke',
      votes: (count: number) =>
        `${count} ${count === 1 ? 'stemme' : 'stemmer'}`,
      closedError: 'Avstemningen er stengt',
      voteRequest: {
        loading: 'Lagrer svar...',
        success: 'Svar lagret',
        error: (err: Error) => `Kunne ikke lagre svar: ${err.message}`,
      },
    },
    rsvp: {
      signup: 'Meld meg på',
      change: 'Endre svar',
      responses: {
        yes: 'Skal',
        maybe: 'Skal kanskje',
        no: 'Skal ikke',
      } as Record<SessionResponse, string>,
      response: {
        loading: 'Svarer...',
        success: (response: SessionResponse) =>
          `Svar ble oppdatert: ${no.session.rsvp.responses[response]}`,
        error: (err: Error) => `Kunne ikke registrere svar: ${err.message}`,
      },
      remove: {
        label: (name: string) => `Fjern ${name}`,
        loading: 'Fjerner påmelding...',
        success: 'Påmelding fjernet',
        error: (err: Error) => `Kunne ikke fjerne påmelding: ${err.message}`,
      },
      manage: {
        add: 'Legg til',
        addSelected: 'Legg til valgte',
        title: 'Legg til deltakere',
        userPlaceholder: 'Velg deltaker',
        addRequest: (count: number) => ({
          loading: 'Legger til deltakere...',
          success: `${count} ${count === 1 ? 'deltaker' : 'deltakere'} lagt til`,
          error: (err: Error) =>
            `Kunne ikke legge til deltakere: ${err.message}`,
        }),
      },
    },
    calendar: {
      subscribe: 'Abonner på kalender',
      copy: 'Kopier kalenderlenke',
      copied: 'Kalenderlenken er kopiert',
      copyFailed: 'Kunne ikke kopiere kalenderlenken',
      valueTitle: 'Din kalenderlenke',
      valueDescription: 'Kopier lenken og lim den inn i kalenderappen din.',
      valueWarning:
        'Ikke del lenken. Den inneholder en API-nøkkel som gir tilgang til kalenderen og lar andre sende inn resultater på dine vegne.',
    },
    errorMessages: {
      no_edit_historical: 'Du kan ikke endre svar på en session tilbake i tid.',
    },
  },
  tournament: {
    title: 'Turnering',
    tieBreakers: 'Tie-breakers',
    tieBreakerTrack: 'Tie-breaker-bane',
    tieBreakerTrackRequired: 'Velg én bane for tie-breakers',
    requiredTieBreaker: 'Påkrevd',
    optionalTieBreaker: 'Valgfri',
    adminPanel: 'Adminpanel',
    groups: 'Grupper',
    roundsPerPlayer: 'Runder per spiller',
    pace: 'Tid mellom matcher',
    usualPace: (gap: string) => `Vanlig ${gap}`,
    finish: 'Ferdig',
    estimatedStart: 'Estimert start',
    groupNames: [
      'Furries',
      'Degenerates',
      'Knob Gobblers',
      'Pedo Flies',
      'Chug Goblins',
      'Basement Dwellers',
      'Mouth Breathers',
      'Dumpster Gremlins',
      'Sweaty Tryhards',
      'Professional Disappointments',
      'Beer Bandits',
      'Certified Disasters',
      'Feral Raccoons',
      'Bottom Feeders',
      'Unwashed Buttholes',
      'Cum Dumpsters',
    ],
    group: 'Gruppe',
    groupStandings: 'Gruppeplassering',
    rank: '#',
    wins: 'W',
    losses: 'L',
    matchesPlayed: 'PL',
    winPercentage: '%',
    groupProgress: (decided: number, total: number) =>
      `${decided} av ${total} gruppematcher avgjort`,
    standingExplanation: {
      head_to_head: 'Avgjort ved direkte match',
      tie_breaker: 'Avgjort ved tie breaker runde',
    },
    renameGroup: 'Endre navn',
    groupName: 'Gruppenavn',
    renameGroupDescription: 'Du klarte ikke dy deg nei, tenkte meg det...',
    groupRenamed: 'Gruppenavnet er oppdatert',
    invalidGroupName: 'Gruppenavnet må inneholde mellom 1 og 100 tegn.',
    invalidGroup: 'Gruppen finnes ikke i denne turneringen.',
    groupSlot: (rank: number, code: string) => {
      const suffixes: Record<number, string> = { 1: 'st', 2: 'nd', 3: 'rd' }
      const suffix =
        rank % 100 >= 11 && rank % 100 <= 13
          ? 'th'
          : (suffixes[rank % 10] ?? 'th')
      return `${rank}${suffix} Gr ${code}`
    },
    winnerCode: 'W',
    loserCode: 'L',
    groupMatches: 'Gruppematcher',
    bracketMatches: 'Sluttspill',
    invalidQualifiers:
      'Velg 2, 4, 8, 16, 32 eller 64 spillere til sluttspillet.',
    doubleSize: 'Dobbel eliminering krever 4 eller 8 spillere i sluttspillet.',
    create: 'Opprett turnering',
    preview: 'Forhåndsvisning',
    start: 'Start turnering',
    startConfirm: 'Bekreft start og lås turneringen',
    started: 'Turneringen er startet',
    saveChanges: 'Lagre endringer',
    discard: 'Forkast endringer',
    unsaved: 'Ulagrede endringer',
    disabled:
      'Turneringen er deaktivert. Velg antall grupper for å aktivere den igjen.',
    conflict:
      'Turneringen er endret. Se gjennom det oppdaterte oppsettet før du prøver igjen.',
    configConflict:
      'Oppsettet er endret av en annen administrator. Last inn det lagrede oppsettet før du fortsetter.',
    reload: 'Last inn lagret oppsett',
    draftDeleteDescription:
      'Vil du slette turneringsoppsettet og forhåndsvisningen?',

    pending: 'Venter',
    frozen: 'Gruppefordeling låst',
    provisional: 'Foreløpig resultat',
    saved: 'Turneringen er lagret',
    deleted: 'Turneringen er slettet',
    deleteTitle: 'Slett turnering',
    deleteDescription:
      'Vil du beholde eller slette turneringens matcher? Andre matcher og fullførte rundetider beholdes. Planlagte tie-breakers slettes.',
    keepResults: 'Slett turnering, behold resultater',
    deleteResults: 'Slett turnering og resultater',
    awarded: 'Tildelt seier',
    groupInfo: (count: number, groups: number) => {
      if (!count)
        return groups > 1
          ? 'Seiersprosenten avgjør på tvers av gruppene. Ved likhet teller innbyrdes oppgjør, deretter tie-breaker.'
          : 'Ved lik seiersprosent teller innbyrdes oppgjør.'
      return count === 1
        ? 'Vinneren i hver gruppe går videre til sluttspillet.'
        : `Topp ${count} spillere i hver gruppe går videre til sluttspillet.`
    },
    conditional: 'Hvis nødvendig',
    invalid: 'Ugyldig turneringsoppsett',
    session: `Sessionen er slettet eller avlyst`,
    awaitingSignups: 'Venter på påmeldinger',
    roster:
      'Deltakerlisten passer ikke turneringsoppsettet. Venter på flere deltakere.',
    tracks: 'Velg minst én bane for hver runde',
    exists: 'Sessionen har allerede en turnering',
    result: 'Velg to ulike, avklarte deltakere og en gyldig vinner',
    invalidParticipant: 'Velg en deltaker fra turneringen.',
    owned: 'Deltakere, session og runde styres av turneringen',
    downstream: 'Angre først resultatene i: ',
  },
  activeEntry: {
    live: 'LIVE',
    now: 'Nå',
    ready: 'Klar',
    next: 'Neste',
    ownNext: 'Din neste match',
    setNow: 'Fest som Nå',
    clearNow: 'Løsne fra Nå',
    pinned: 'Festet',
    undo: 'Angre',
    toast: {
      loading: 'Oppdaterer Nå…',
      pinned: 'Festet som Nå',
      cleared: 'Tilbake til automatisk valg',
      undone: 'Angret',
      error: 'Klarte ikke oppdatere Nå',
    },
    error: {
      notSelectable:
        'Bare uspilte oppføringer i denne sessionen kan settes som Nå',
    },
  },
  broadcast: {
    offline: 'Frakoblet',
    retrying: 'Henter på nytt',
    failed: 'Kunne ikke hente tidene',
    matchNotFound: 'Fant ikke matchen',
    unknownTrack: 'Ukjent bane',
    aborted: 'Avbrutt',
    fullscreen: 'Fullskjerm',
    exitFullscreen: 'Lukk fullskjerm',
    close: 'Lukk',
    sectorTime: 'Sektortid',
    personalBest: 'Personlig beste',
    bestSector: 'Beste sektor',
    lap: (lap: number) => `Runde ${lap}`,
    error: { invalid_layout: 'Banen har et ugyldig oppsett.' },
  },
  match: {
    vs: 'vs',
    title: 'Matcher',
    description: '1v1 Konkurranser',
    edit: 'Rediger match',
    new: 'Ny match',
    noMatches: 'Ingen matcher funnet.',
    untimed: 'Matcher uten tid',
    duration: 'Tid',
    unknownUser: '---',
    stage: {
      group: 'Gruppespill',
      eight: 'Åttendelsfinale',
      quarter: 'Kvartfinale',
      semi: 'Semifinale',
      bronze: 'Bronsefinale',
      final: 'Finale',
      loser_eight: 'Taperåttendelsfinale',
      loser_quarter: 'Taperkvartfinale',
      loser_semi: 'Tapersemifinale',
      loser_bronze: 'Taperbronsefinale',
      loser_final: 'Taperfinale',
      grand_final: 'Grand finale',
      grand_final_reset: 'Avgjørende grand finale',
    } as Record<MatchStage, string>,
    stageCode: (stage: MatchStage | null) => {
      if (!stage) return 'M'
      if (stage.startsWith('round_')) return `R${stage.slice(6)}-`
      return matchStageCodes[stage]
    },
    form: {
      user1: 'Spiller 1',
      user2: 'Spiller 2',
      track: 'Bane',
      session: 'Session',
      status: 'Status',
      winner: 'Vinner',
      loser: 'Taper',
      stage: 'Nivå',
      comment: 'Kommentar',
    },
    placeholder: {
      selectUser1: 'Velg spiller 1',
      selectUser2: 'Velg spiller 2',
      selectTrack: 'Velg bane',
      selectSession: 'Velg session',
      selectWinner: 'Velg vinner',
      none: 'Ingen',
    },
    toast: {
      validationError: 'Du må fylle ut alle feltene...',
      create: {
        loading: 'Oppretter match...',
        success: 'Match opprettet!',
        error: 'Klarte ikke opprette match',
      },
      update: {
        loading: 'Oppdaterer match...',
        success: 'Match oppdatert!',
        error: (err: Error) => err.message || 'Klarte ikke oppdatere match',
      },
      delete: {
        loading: 'Sletter match...',
        success: 'Match slettet!',
        error: 'Klarte ikke slette match',
      },
      swap: {
        loading: 'Bytter plass...',
        success: 'Spillerne har byttet plass!',
        error: (err: Error) => err.message || 'Klarte ikke bytte plass',
      },
    },
    swapSeats: 'Bytt plass',
    error: {
      planned_winner:
        'Du kan ikke sette en vinner på en match før den er ferdig.',
      invalid_winner: 'Vinneren må være en av deltakerne.',
      same_user: 'Begge deltakerne kan ikke være den samme spilleren.',
      swap_players: 'Begge plassene må ha en spiller før de kan byttes.',
    },
  },
  error: {
    title: 'Noe gikk galt 🥵',
    description: getRandomItem([
      'Nå har du faen meg rota det til... Skjerpings!',
      'Hvordan har du fått til dette da?',
      'Du en er skuffelse for familien din og alle i verden hater deg.',
      'Nå dreit du deg ut',
      'Dumme faen',
      'Nå tisset du på leggen',
      'Straffeshot på deg!',
    ]),
    retryAction: 'Gå tilbake',
    messages: {
      session_not_selected:
        'Du må velge en session, vennligst ikke reproduser.',
      update_email: 'Du må oppdatere e-post og passord før du kan gjøre noe.',
      missing_files: 'Du har ikke valgt noen filer',
      missing_data: 'Ingen data ble sendt',
      missing_jwt: 'Du har ingen JWT token... Gro en hjerne og prøv igjen',
      incorrect_login: 'Brukernavn eller passord er feil, prøv igjen.',
      missing_login: 'Enten brukernavn eller passord mangler...',
      db_failed: 'Databasen sa nei',
      incorrect_password:
        'Passordet er feil... Det er lov å ikke være tilbakestående',
      insufficient_permissions:
        'Du får ikke lov til å gjøre dette din hårete faen.',
      invalid_jwt:
        'Jeg vet ikke hvordan du har fått til dette, men jwt-en din inneholder ikke brukerdata...',
      connection_failed: (error: Error) =>
        `Klarer ikke koble til Svetlana '${error.name} - ${error.message}'`,
      not_in_db: (item: string) => `Fant ikke '${item}' på mainframen`,
      unknown_error: 'Ngl, jeg aaner ikke hva som skjedde her...',
      invalid_request: (type: string) =>
        `Svetlana mottok noe søppel av en '${type}' som gir null mening, prøv igjen.`,
      email_already_exists:
        'E-posten er allerede registrert, prøv med en annen mail din idiot.',
      update_failed: 'Oppdatering feilet, prøv igjen.',
    },
  },
  timeEntry: {
    title: 'Rundetider',
    receivedUpdate: 'Rundetidene ble oppdatert',
    dnf: 'DNF',
    drivingTime: 'Kjøretid',
    medals: {
      author: 'Author',
      gold: 'Gull',
      silver: 'Sølv',
      bronze: 'Bronse',
      none: 'Ingen medalje',
    },
    gap: {
      leader: 'Leader',
      interval: 'Interval',
    } as Record<GapType, string>,
    input: {
      validationError: 'Du må fylle ut alle feltene...',
      create: {
        title: 'Registrer tid',
        description: 'Tiden din publiseres asap zulu.',
      },
      edit: {
        title: 'Rediger tid',
        description: 'Du gjør nå endringer på en eksisterende tid.',
      },
      submit: getRandomItem(['Yeeeehaw', 'Jeg elsker øl!', 'Registrer']),
      update: 'Oppdater',
      noUser: 'Du må velge en bruker, idiot!',
      noTrack: 'Du må velge en bane, din bøtte!',
      noChanges: 'Du har ikke gjort noen endringer...',
      chug: 'Chuggetid',
      fieldName: {
        comment: 'Kommentar',
      },
      placeholder: {
        track: 'Velg bane',
        user: 'Velg spiller',
        session: 'Velg session',
        comment: 'Chugga dårligere enn bestemoren min...',
      },
      createRequest: {
        loading: 'Registrerer rundetiden',
        success: (laptime: string) => `Rundetiden ble registrert: ${laptime}`,
        error: (err: Error) =>
          `Kunne ikke registrere rundetiden: ${err.message}`,
      },
      editRequest: {
        loading: 'Endrer rundetiden',
        success: 'Rundetiden ble endret',
        error: (err: Error) => `Endring feilet: ${err.message}`,
      },
      deleteRequest: {
        loading: 'Sletter rundetiden',
        success: 'Rundetiden ble slettet',
        error: (err: Error) => `Sletting feilet: ${err.message}`,
      },
    },
  },
  tracks: {
    title: 'Baner',
    description: 'Oversikt over banetider per bane.',
    customDescription: 'Baner vi har laget selv.',
    mostPlayedDescription: 'De mest kjørte banene.',
    otherEnvironment: 'Annet',
    receivedUpdate: 'Banene ble oppdatert',
    by: 'av',
    links: {
      viewer: 'Vis i 3D',
      download: 'Last ned',
    },
    minimap: {
      title: 'Banekart',
      alt: (name: string) => `Banekart for ${name}`,
      length: 'Lengde',
      bestTime: 'Beste tid',
      bestLap: 'Beste runde',
      laps: 'Runder',
      topSpeed: 'Toppfart',
      sectors: 'Sektorer',
      sector: (number: number) => `S${number}`,
      noTime: 'Ingen tid',
    },
    nickname: {
      title: 'Kallenavn',
      add: 'Gi kallenavn',
      edit: 'Endre kallenavn',
      description:
        'Kallenavnet vises i stedet for banenavnet. La feltet stå tomt for å fjerne det.',
      saved: 'Kallenavnet ble lagret',
      removed: 'Kallenavnet ble fjernet',
      tooLong: (max: number) =>
        `Kallenavnet kan ikke være lengre enn ${max} tegn`,
    },
    deleted: 'Banen er slettet',
    import: {
      title: 'Legg til bane',
      description:
        'Lim inn en lenke fra Trackmania Turbo, trackmania.com eller Trackmania Exchange.',
      link: 'Lenke til banen',
      submit: 'Legg til',
      added: (name: string) => `${name} ble lagt til`,
      updated: (name: string) =>
        `Manglende informasjon om ${name} ble lagt til`,
      unsupportedLink:
        'Lenken støttes ikke. Bruk en banelenke fra Trackmania Turbo, trackmania.com eller Trackmania Exchange.',
      notFound: 'Fant ikke banen bak lenken.',
      fetchFailed: 'Klarte ikke å hente baneinformasjon. Prøv igjen senere.',
      alreadyExists: (name: string) => `${name} finnes allerede`,
    },
    level: {
      custom: 'Custom',
      white: 'White',
      green: 'Green',
      blue: 'Blue',
      red: 'Red',
      black: 'Black',
    } as Record<TrackLevel, string>,
    type: {
      drift: 'Drift',
      valley: 'Valley',
      lagoon: 'Lagoon',
      stadium: 'Stadium',
    } as Record<string, string>,
  },
  chugs: {
    title: 'Chuggetider',
    description: 'Top degenerates',
    mode: {
      average: 'Snitt',
      best: 'Beste',
    } as Record<ChugMode, string>,
    best: {
      global: 'Raskeste chug',
      personal: 'Personlig beste chug',
    },
  },
  podium: {
    place: (place: number) => `${place}. plass`,
  },
  users: {
    title: 'Spillere',
    description:
      'Samlet rating og endring i plassering de siste tre øktene med resultater.',
    receivedUpdate: 'Spillerne ble oppdatert',
  },
  common: {
    cancelEntity: 'Avlys',
    status: {
      in_progress: 'Pågår',
      draft: 'Utkast',
      planned: 'Planlagt',
      completed: 'Ferdig',
      cancelled: 'Avlyst',
    } as Record<EntryStatus, string>,
    confirm: 'Sikker?',
    now: 'Nå',
    relativeTime: {
      now: 'nå',
      tomorrow: 'i morgen',
      yesterday: 'i går',
      comingWeekday: (weekday: string) => `på ${weekday}`,
      pastWeekday: (weekday: string) => `i ${weekday}`,
      nextWeekday: (weekday: string) => `neste ${weekday}`,
      previousWeekday: (weekday: string) => `forrige ${weekday}`,
      future: (distance: string) => `om ${distance}`,
      past: (distance: string) => `for ${distance} siden`,
      and: (first: string, second: string) => `${first} og ${second}`,
      minutes: (count: number) =>
        `${count} ${count === 1 ? 'minutt' : 'minutter'}`,
      shortMinutes: (count: number) => `${count} min`,
      hours: (count: number) => `${count} ${count === 1 ? 'time' : 'timer'}`,
      days: (count: number) => `${count} ${count === 1 ? 'dag' : 'dager'}`,
      weeks: (count: number) => `${count} ${count === 1 ? 'uke' : 'uker'}`,
      months: (count: number) =>
        `${count} ${count === 1 ? 'måned' : 'måneder'}`,
      years: (count: number) => `${count} år`,
    },
    new: 'Ny',
    edit: 'Rediger',
    delete: 'Slett',
    remove: 'Fjern',
    save: 'Lagre',
    showAll: 'Vis alle',
    show: 'Vis',
    hide: 'Skjul',
    home: 'Hjem',
    continue: 'Kjør',
    back: 'Tilbake',
    cancel: getRandomItem([
      'Abort mission',
      'Avbryt',
      'Cap',
      'Føkk dette',
      'Nah',
      'Jeg ombestemte meg',
      'Regretti spaghetti',
      'Vil ikke',
    ]),
    noItems: getRandomItem([
      'Det finnes ikke en dritt her 🥵',
      'Her var det tomt...',
      'Har du gått feil?',
    ]),
    seeMore: 'Se mer',
    showMore: 'Vis flere',
    showLess: 'Vis færre',
    groupBy: {
      year: 'År',
      month: 'Måned',
      week: 'Uke',
    },
    week: (week: number, year: number) => `Uke ${week}, ${year}`,
  },
} as const

const loc: Record<Locale, Localization> = {
  no,
}

export default loc
