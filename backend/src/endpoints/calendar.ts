import express from 'express'
import CalendarManager from '../managers/calendar.manager'
import { requireApiToken } from './apiAuth'

export function createCalendarRouter(origin: URL) {
  const router = express.Router()
  router.get(
    '/api/sessions/calendar.ics',
    requireApiToken({ allowQuery: true }),
    async (_req, res) => {
      const calendar = await CalendarManager.getAllSessionsCalendar(
        new URL(origin)
      )
      res
        .type('text/calendar; charset=utf-8')
        .setHeader('Content-Disposition', 'inline; filename="sessions.ics"')
        .setHeader('Cache-Control', 'no-store')
        .send(calendar)
    }
  )
  return router
}
