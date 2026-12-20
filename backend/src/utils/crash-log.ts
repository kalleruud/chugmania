function logCrash(error: unknown): void {
  console.error(new Date().toISOString(), 'Server crashed:', error)
  process.exit(1)
}

process.on('uncaughtException', logCrash)
process.on('unhandledRejection', logCrash)
