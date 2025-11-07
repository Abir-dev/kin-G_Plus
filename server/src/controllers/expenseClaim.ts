import { Request, Response } from 'express'
import { PrismaClient } from '../generated/prisma'

const prisma = new PrismaClient()

// Create a new expense claim
export const createExpenseClaim = async (req: Request, res: Response) => {
  try {
    const {
      category,
      amount,
      description,
      receipts,
      reportingManagerId,
      fromDate,
      toDate,
      location,
      currency,
      billNumber,
      percentageOfOfficialUse,
      vendor,
      comment
    } = req.body

    const requestingUser = req.user

    if (!category || !amount || !description || !reportingManagerId) {
      return res.status(400).json({
        error: 'category, amount, description, and reportingManagerId are required'
      })
    }

    // Get employee ID from the authenticated user
    // First, get the user with their employeeId
    const user = await prisma.user.findUnique({
      where: { id: requestingUser?.id },
      select: { employeeId: true }
    })

    if (!user || !user.employeeId) {
      return res.status(404).json({ error: 'Employee record not found for this user. Please contact HR to link your employee record.' })
    }

    // Then get the employee using the employeeId
    const employee = await prisma.employee.findUnique({
      where: { id: user.employeeId },
      include: {
        official: true,
        user: true
      }
    })

    if (!employee) {
      return res.status(404).json({ error: 'Employee record not found. Please contact HR.' })
    }

    const employeeId = employee.id

    // Get employee name
    const employeeName = employee.official
      ? `${employee.official.firstName} ${employee.official.lastName}`.trim()
      : employee.employeeId

    // Verify reporting manager exists and get their employee details
    const reportingManager = await prisma.employee.findUnique({
      where: { id: reportingManagerId },
      include: {
        official: true,
        user: true
      }
    })

    if (!reportingManager) {
      return res.status(404).json({ error: 'Reporting manager not found' })
    }

    // Create expense claim
    const expenseClaim = await prisma.expenseClaim.create({
      data: {
        employeeId,
        employeeName,
        category,
        amount: parseFloat(amount),
        description,
        receipts: receipts || [],
        reportingManagerId,
        fromDate: fromDate ? new Date(fromDate) : null,
        toDate: toDate ? new Date(toDate) : null,
        location: location || null,
        currency: currency || 'INR',
        billNumber: billNumber || null,
        percentageOfOfficialUse: percentageOfOfficialUse ? parseFloat(percentageOfOfficialUse) : 100,
        vendor: vendor || null,
        comment: comment || null,
        status: 'pending',
        createdAt: new Date()
      },
      include: {
        employee: {
          include: {
            official: true,
            user: true
          }
        },
        reportingManager: {
          include: {
            official: true,
            user: true
          }
        },
        expensePaid: true
      }
    })

    return res.status(201).json(expenseClaim)
  } catch (error: any) {
    console.error('Error creating expense claim:', error)
    return res.status(500).json({ error: 'Failed to create expense claim', details: error.message })
  }
}

// Get all expense claims with optional filtering
export const getExpenseClaims = async (req: Request, res: Response) => {
  try {
    const { employeeId, status, category } = req.query
    const requestingUser = req.user

    const isAdmin = requestingUser?.role === 'global_admin' || requestingUser?.role === 'hr_manager'
    const isManager = requestingUser?.role === 'manager'

    // Build where clause
    const where: any = {}

    // If not admin/manager, only show their own claims
    if (!isAdmin && !isManager) {
      const employee = await prisma.employee.findFirst({
        where: { user: { id: requestingUser?.id } }
      })
      if (employee) {
        where.employeeId = employee.id
      } else {
        return res.status(404).json({ error: 'Employee record not found' })
      }
    } else if (employeeId) {
      where.employeeId = employeeId as string
    }

    if (status) {
      where.status = status
    }

    if (category) {
      where.category = category
    }

    const expenseClaims = await prisma.expenseClaim.findMany({
      where,
      include: {
        employee: {
          include: {
            official: true,
            user: true
          }
        },
        reportingManager: {
          include: {
            official: true,
            user: true
          }
        },
        expensePaid: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    })

    return res.json(expenseClaims)
  } catch (error: any) {
    console.error('Error fetching expense claims:', error)
    return res.status(500).json({ error: 'Failed to fetch expense claims', details: error.message })
  }
}

// Get expense claims by reporting manager
export const getExpenseClaimsByReportingManager = async (req: Request, res: Response) => {
  try {
    const requestingUser = req.user

    // Get employee ID from the authenticated user
    const employee = await prisma.employee.findFirst({
      where: { user: { id: requestingUser?.id } }
    })

    if (!employee) {
      return res.status(404).json({ error: 'Employee record not found for this user' })
    }

    const employeeId = employee.id

    // Get all expense claims where this employee is the reporting manager
    const expenseClaims = await prisma.expenseClaim.findMany({
      where: {
        reportingManagerId: employeeId,
        status: { in: ['pending', 'approved'] } // Show pending and approved claims
      },
      include: {
        employee: {
          include: {
            official: true,
            user: true
          }
        },
        reportingManager: {
          include: {
            official: true,
            user: true
          }
        },
        expensePaid: true
      },
      orderBy: {
        createdAt: 'desc'
      }
    })

    return res.json(expenseClaims)
  } catch (error: any) {
    console.error('Error fetching expense claims by reporting manager:', error)
    return res.status(500).json({ error: 'Failed to fetch expense claims', details: error.message })
  }
}

// Get a specific expense claim
export const getExpenseClaimById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const requestingUser = req.user

    const expenseClaim = await prisma.expenseClaim.findUnique({
      where: { id },
      include: {
        employee: {
          include: {
            official: true,
            user: true
          }
        },
        reportingManager: {
          include: {
            official: true,
            user: true
          }
        },
        expensePaid: true
      }
    })

    if (!expenseClaim) {
      return res.status(404).json({ error: 'Expense claim not found' })
    }

    // Authorization: Users can only view their own claims unless they're admin/hr/manager
    const isAdmin = requestingUser?.role === 'global_admin' || requestingUser?.role === 'hr_manager'
    const isManager = requestingUser?.role === 'manager'

    if (!isAdmin && !isManager) {
      const employee = await prisma.employee.findFirst({
        where: { user: { id: requestingUser?.id } }
      })
      if (!employee || expenseClaim.employeeId !== employee.id) {
        return res.status(403).json({ error: 'You can only view your own expense claims' })
      }
    }

    return res.json(expenseClaim)
  } catch (error: any) {
    console.error('Error fetching expense claim:', error)
    return res.status(500).json({ error: 'Failed to fetch expense claim', details: error.message })
  }
}

// Update expense claim status (approve/reject/pay)
export const updateExpenseClaimStatus = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const { status } = req.body
    const requestingUser = req.user

    // Validate status
    const validStatuses = ['approved', 'rejected', 'paid']
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        error: 'Invalid status. Must be one of: approved, rejected, paid'
      })
    }

    // Get the expense claim
    const expenseClaim = await prisma.expenseClaim.findUnique({
      where: { id },
      include: {
        reportingManager: {
          include: {
            user: true
          }
        }
      }
    })

    if (!expenseClaim) {
      return res.status(404).json({ error: 'Expense claim not found' })
    }

    // Authorization: Only the reporting manager, admins, or HR can change status
    const isAdmin = requestingUser?.role === 'global_admin' || requestingUser?.role === 'hr_manager'
    const isManager = requestingUser?.role === 'manager'

    if (!isAdmin && !isManager) {
      return res.status(403).json({ error: 'You do not have permission to change expense claim status' })
    }

    // If manager, verify they are the reporting manager
    if (isManager && !isAdmin) {
      const employee = await prisma.employee.findFirst({
        where: { user: { id: requestingUser?.id } }
      })
      if (!employee || expenseClaim.reportingManagerId !== employee.id) {
        return res.status(403).json({ error: 'You can only approve/reject expense claims assigned to you' })
      }
    }

    // Update the status
    const updatedExpenseClaim = await prisma.expenseClaim.update({
      where: { id },
      data: {
        status: status as 'approved' | 'rejected' | 'paid'
      },
      include: {
        employee: {
          include: {
            official: true,
            user: true
          }
        },
        reportingManager: {
          include: {
            official: true,
            user: true
          }
        },
        expensePaid: true
      }
    })

    return res.json(updatedExpenseClaim)
  } catch (error: any) {
    console.error('Error updating expense claim status:', error)
    return res.status(500).json({ error: 'Failed to update expense claim status', details: error.message })
  }
}

// Mark expense claim as paid and upload bills
export const markExpenseAsPaid = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const { bills } = req.body
    const requestingUser = req.user

    if (!bills || !Array.isArray(bills) || bills.length === 0) {
      return res.status(400).json({ error: 'Bills array is required and must not be empty' })
    }

    // Get the expense claim
    const expenseClaim = await prisma.expenseClaim.findUnique({
      where: { id },
      include: {
        reportingManager: {
          include: {
            user: true
          }
        }
      }
    })

    if (!expenseClaim) {
      return res.status(404).json({ error: 'Expense claim not found' })
    }

    // Authorization: Only the reporting manager, admins, or HR can mark as paid
    const isAdmin = requestingUser?.role === 'global_admin' || requestingUser?.role === 'hr_manager'
    const isManager = requestingUser?.role === 'manager'

    if (!isAdmin && !isManager) {
      return res.status(403).json({ error: 'You do not have permission to mark expense claims as paid' })
    }

    // If manager, verify they are the reporting manager
    if (isManager && !isAdmin) {
      const employee = await prisma.employee.findFirst({
        where: { user: { id: requestingUser?.id } }
      })
      if (!employee || expenseClaim.reportingManagerId !== employee.id) {
        return res.status(403).json({ error: 'You can only mark expense claims assigned to you as paid' })
      }
    }

    // Only allow marking as paid if status is approved
    if (expenseClaim.status !== 'approved') {
      return res.status(400).json({ error: 'Can only mark approved expense claims as paid' })
    }

    // Update status to paid and create/update ExpensePaid record
    const updatedExpenseClaim = await prisma.$transaction(async (tx) => {
      // Update status
      await tx.expenseClaim.update({
        where: { id },
        data: {
          status: 'paid'
        }
      })

      // Create or update ExpensePaid record
      await tx.expensePaid.upsert({
        where: { expenseClaimId: id },
        update: {
          bills: bills
        },
        create: {
          expenseClaimId: id,
          bills: bills
        }
      })

      // Fetch the updated claim with expensePaid
      return await tx.expenseClaim.findUnique({
        where: { id },
        include: {
          employee: {
            include: {
              official: true,
              user: true
            }
          },
          reportingManager: {
            include: {
              official: true,
              user: true
            }
          },
          expensePaid: true
        }
      })
    })

    return res.json(updatedExpenseClaim)
  } catch (error: any) {
    console.error('Error marking expense claim as paid:', error)
    return res.status(500).json({ error: 'Failed to mark expense claim as paid', details: error.message })
  }
}

// Update expense claim
export const updateExpenseClaim = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const {
      category,
      amount,
      description,
      receipts,
      reportingManagerId,
      fromDate,
      toDate,
      location,
      currency,
      billNumber,
      percentageOfOfficialUse,
      vendor,
      comment
    } = req.body

    const requestingUser = req.user

    // Get the expense claim
    const expenseClaim = await prisma.expenseClaim.findUnique({
      where: { id }
    })

    if (!expenseClaim) {
      return res.status(404).json({ error: 'Expense claim not found' })
    }

    // Authorization: Users can only update their own claims unless they're admin/hr
    const isAdmin = requestingUser?.role === 'global_admin' || requestingUser?.role === 'hr_manager'

    if (!isAdmin) {
      const employee = await prisma.employee.findFirst({
        where: { user: { id: requestingUser?.id } }
      })
      if (!employee || expenseClaim.employeeId !== employee.id) {
        return res.status(403).json({ error: 'You can only update your own expense claims' })
      }
    }

    // Only allow updates if status is pending
    if (expenseClaim.status !== 'pending') {
      return res.status(400).json({ error: 'Can only update expense claims with pending status' })
    }

    // Build update data
    const updateData: any = {}

    if (category !== undefined) updateData.category = category
    if (amount !== undefined) updateData.amount = parseFloat(amount)
    if (description !== undefined) updateData.description = description
    if (receipts !== undefined) updateData.receipts = receipts
    if (reportingManagerId !== undefined) {
      // Verify reporting manager exists
      const reportingManager = await prisma.employee.findUnique({
        where: { id: reportingManagerId }
      })
      if (!reportingManager) {
        return res.status(404).json({ error: 'Reporting manager not found' })
      }
      updateData.reportingManagerId = reportingManagerId
    }
    if (fromDate !== undefined) updateData.fromDate = fromDate ? new Date(fromDate) : null
    if (toDate !== undefined) updateData.toDate = toDate ? new Date(toDate) : null
    if (location !== undefined) updateData.location = location
    if (currency !== undefined) updateData.currency = currency
    if (billNumber !== undefined) updateData.billNumber = billNumber
    if (percentageOfOfficialUse !== undefined) updateData.percentageOfOfficialUse = parseFloat(percentageOfOfficialUse)
    if (vendor !== undefined) updateData.vendor = vendor
    if (comment !== undefined) updateData.comment = comment

    const updatedExpenseClaim = await prisma.expenseClaim.update({
      where: { id },
      data: updateData,
      include: {
        employee: {
          include: {
            official: true,
            user: true
          }
        },
        reportingManager: {
          include: {
            official: true,
            user: true
          }
        },
        expensePaid: true
      }
    })

    return res.json(updatedExpenseClaim)
  } catch (error: any) {
    console.error('Error updating expense claim:', error)
    return res.status(500).json({ error: 'Failed to update expense claim', details: error.message })
  }
}

// Delete expense claim
export const deleteExpenseClaim = async (req: Request, res: Response) => {
  try {
    const { id } = req.params
    const requestingUser = req.user

    // Get the expense claim
    const expenseClaim = await prisma.expenseClaim.findUnique({
      where: { id }
    })

    if (!expenseClaim) {
      return res.status(404).json({ error: 'Expense claim not found' })
    }

    // Authorization: Users can only delete their own claims unless they're admin/hr
    const isAdmin = requestingUser?.role === 'global_admin' || requestingUser?.role === 'hr_manager'

    if (!isAdmin) {
      const employee = await prisma.employee.findFirst({
        where: { user: { id: requestingUser?.id } }
      })
      if (!employee || expenseClaim.employeeId !== employee.id) {
        return res.status(403).json({ error: 'You can only delete your own expense claims' })
      }
    }

    // Only allow deletion if status is pending
    if (expenseClaim.status !== 'pending') {
      return res.status(400).json({ error: 'Can only delete expense claims with pending status' })
    }

    await prisma.expenseClaim.delete({
      where: { id }
    })

    return res.status(204).send()
  } catch (error: any) {
    console.error('Error deleting expense claim:', error)
    return res.status(500).json({ error: 'Failed to delete expense claim', details: error.message })
  }
}
