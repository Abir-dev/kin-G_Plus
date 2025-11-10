import { Request, Response } from 'express'
import { PrismaClient } from '../generated/prisma'
import logger from '../logger/logger'

const prisma = new PrismaClient()

// Get all holidays
export const getHolidays = async (req: Request, res: Response) => {
  try {
    const holidays = await prisma.holiday.findMany({
      orderBy: { date: 'asc' }
    })

    logger.info(`Fetched ${holidays.length} holidays`)
    return res.json(holidays)
  } catch (err: any) {
    logger.error('Get holidays error:', err)
    return res.status(500).json({ error: 'Failed to fetch holidays', details: err?.message })
  }
}

// Get holidays for a specific date range
export const getHolidaysByDateRange = async (req: Request, res: Response) => {
  try {
    const { startDate, endDate } = req.query

    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'startDate and endDate are required' })
    }

    const start = new Date(startDate as string)
    const end = new Date(endDate as string)

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' })
    }

    const holidays = await prisma.holiday.findMany({
      where: {
        date: {
          gte: start,
          lte: end
        }
      },
      orderBy: { date: 'asc' }
    })

    logger.info(`Fetched ${holidays.length} holidays between ${startDate} and ${endDate}`)
    return res.json(holidays)
  } catch (err: any) {
    logger.error('Get holidays by date range error:', err)
    return res.status(500).json({ error: 'Failed to fetch holidays', details: err?.message })
  }
}

// Get a specific holiday by ID
export const getHolidayById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params

    const holiday = await prisma.holiday.findUnique({
      where: { id }
    })

    if (!holiday) {
      return res.status(404).json({ error: 'Holiday not found' })
    }

    logger.info(`Fetched holiday ${id}`)
    return res.json(holiday)
  } catch (err: any) {
    logger.error('Get holiday by ID error:', err)
    return res.status(500).json({ error: 'Failed to fetch holiday', details: err?.message })
  }
}

// Create a new holiday (Admin only)
export const createHoliday = async (req: Request, res: Response) => {
  try {
    const requestingUser = req.user
    const { date, name, description } = req.body

    // Only admins can create holidays
    if (requestingUser?.role !== 'global_admin') {
      return res.status(403).json({
        error: 'Only admins can create holidays'
      })
    }

    if (!date || !name || !description) {
      return res.status(400).json({
        error: 'date, name, and description are required'
      })
    }

    const holidayDate = new Date(date)
    if (isNaN(holidayDate.getTime())) {
      return res.status(400).json({ error: 'Invalid date format' })
    }

    // Normalize to start of day
    const normalizedDate = new Date(holidayDate.getFullYear(), holidayDate.getMonth(), holidayDate.getDate())

    // Get day of week
    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    const dayOfWeek = daysOfWeek[normalizedDate.getDay()]

    // Check if holiday already exists
    const existingHoliday = await prisma.holiday.findUnique({
      where: { date: normalizedDate }
    })

    if (existingHoliday) {
      return res.status(400).json({ error: 'Holiday already exists for this date' })
    }

    const holiday = await prisma.holiday.create({
      data: {
        date: normalizedDate,
        name,
        description,
        dayOfWeek
      }
    })

    logger.info(`Holiday created: ${holiday.id} (${name}) by ${requestingUser.email}`)
    return res.status(201).json(holiday)
  } catch (err: any) {
    logger.error('Create holiday error:', err)
    return res.status(500).json({ error: 'Failed to create holiday', details: err?.message })
  }
}

// Update holiday (Admin only)
export const updateHoliday = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const requestingUser = req.user
    const { date, name, description } = req.body

    // Only admins can update holidays
    if (requestingUser?.role !== 'global_admin') {
      return res.status(403).json({
        error: 'Only admins can update holidays'
      })
    }

    const holiday = await prisma.holiday.findUnique({
      where: { id }
    })

    if (!holiday) {
      return res.status(404).json({ error: 'Holiday not found' })
    }

    const updateData: any = {}

    if (date) {
      const holidayDate = new Date(date)
      if (isNaN(holidayDate.getTime())) {
        return res.status(400).json({ error: 'Invalid date format' })
      }

      const normalizedDate = new Date(holidayDate.getFullYear(), holidayDate.getMonth(), holidayDate.getDate())

      // Check if another holiday exists on this date
      if (normalizedDate.getTime() !== holiday.date.getTime()) {
        const existingHoliday = await prisma.holiday.findUnique({
          where: { date: normalizedDate }
        })

        if (existingHoliday) {
          return res.status(400).json({ error: 'Holiday already exists for this date' })
        }
      }

      updateData.date = normalizedDate

      // Update day of week
      const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
      updateData.dayOfWeek = daysOfWeek[normalizedDate.getDay()]
    }

    if (name) updateData.name = name
    if (description) updateData.description = description

    const updatedHoliday = await prisma.holiday.update({
      where: { id },
      data: updateData
    })

    logger.info(`Holiday updated: ${id} by ${requestingUser.email}`)
    return res.json(updatedHoliday)
  } catch (err: any) {
    logger.error('Update holiday error:', err)
    return res.status(500).json({ error: 'Failed to update holiday', details: err?.message })
  }
}

// Delete holiday (Admin only)
export const deleteHoliday = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const requestingUser = req.user

    // Only admins can delete holidays
    if (requestingUser?.role !== 'global_admin') {
      return res.status(403).json({
        error: 'Only admins can delete holidays'
      })
    }

    const holiday = await prisma.holiday.findUnique({
      where: { id }
    })

    if (!holiday) {
      return res.status(404).json({ error: 'Holiday not found' })
    }

    await prisma.holiday.delete({
      where: { id }
    })

    logger.info(`Holiday deleted: ${id} (${holiday.name}) by ${requestingUser.email}`)
    return res.json({ message: 'Holiday deleted successfully' })
  } catch (err: any) {
    logger.error('Delete holiday error:', err)
    return res.status(500).json({ error: 'Failed to delete holiday', details: err?.message })
  }
}
