import React, { useEffect, useState } from 'react'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Calendar as CalendarIcon,
  Plus,
  Edit2,
  Trash2,
  AlertCircle
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/contexts/AuthContext'
import {
  getHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday
} from '@/api/holidays'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

interface Holiday {
  id: string
  date: string
  name: string
  description: string
  dayOfWeek: string
  createdAt?: string
  updatedAt?: string
}

const HolidayManagement: React.FC = () => {
  const { user } = useAuth()
  const { toast } = useToast()
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [loading, setLoading] = useState(true)
  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [selectedHoliday, setSelectedHoliday] = useState<Holiday | null>(null)
  const [formData, setFormData] = useState({
    date: '',
    name: '',
    description: ''
  })

  // Check if user is admin
  const isAdmin = user?.role === 'global_admin'

  useEffect(() => {
    loadHolidays()
  }, [])

  const loadHolidays = async () => {
    try {
      setLoading(true)
      const data = await getHolidays()
      setHolidays(data)
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load holidays',
        variant: 'destructive'
      })
    } finally {
      setLoading(false)
    }
  }

  const handleAddHoliday = async () => {
    if (!formData.date || !formData.name || !formData.description) {
      toast({
        title: 'Error',
        description: 'All fields are required',
        variant: 'destructive'
      })
      return
    }

    try {
      await createHoliday({
        date: new Date(formData.date).toISOString(),
        name: formData.name,
        description: formData.description
      })

      toast({
        title: 'Success',
        description: 'Holiday added successfully'
      })

      setFormData({ date: '', name: '', description: '' })
      setIsAddModalOpen(false)
      loadHolidays()
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to add holiday',
        variant: 'destructive'
      })
    }
  }

  const handleEditHoliday = async () => {
    if (!selectedHoliday) return

    if (!formData.date || !formData.name || !formData.description) {
      toast({
        title: 'Error',
        description: 'All fields are required',
        variant: 'destructive'
      })
      return
    }

    try {
      await updateHoliday(selectedHoliday.id, {
        date: new Date(formData.date).toISOString(),
        name: formData.name,
        description: formData.description
      })

      toast({
        title: 'Success',
        description: 'Holiday updated successfully'
      })

      setFormData({ date: '', name: '', description: '' })
      setSelectedHoliday(null)
      setIsEditModalOpen(false)
      loadHolidays()
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update holiday',
        variant: 'destructive'
      })
    }
  }

  const handleDeleteHoliday = async (holidayId: string) => {
    if (!window.confirm('Are you sure you want to delete this holiday?')) {
      return
    }

    try {
      await deleteHoliday(holidayId)

      toast({
        title: 'Success',
        description: 'Holiday deleted successfully'
      })

      loadHolidays()
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete holiday',
        variant: 'destructive'
      })
    }
  }

  const openEditModal = (holiday: Holiday) => {
    setSelectedHoliday(holiday)
    const date = new Date(holiday.date)
    setFormData({
      date: date.toISOString().split('T')[0],
      name: holiday.name,
      description: holiday.description
    })
    setIsEditModalOpen(true)
  }

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, date: e.target.value })
  }

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5" />
              Access Denied
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-600">
              Only administrators can access this page.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Holiday Management</h1>
          <p className="text-gray-600 mt-1">
            Manage company holidays for the year
          </p>
        </div>
        <Button
          onClick={() => {
            setFormData({ date: '', name: '', description: '' })
            setIsAddModalOpen(true)
          }}
          className="gap-2"
        >
          <Plus className="w-4 h-4" />
          Add Holiday
        </Button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Total Holidays</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{holidays.length}</div>
            <p className="text-xs text-gray-600 mt-1">This year</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Upcoming</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {holidays.filter(h => new Date(h.date) > new Date()).length}
            </div>
            <p className="text-xs text-gray-600 mt-1">From today onwards</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Weekends</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {holidays.filter(h => h.dayOfWeek === 'Saturday' || h.dayOfWeek === 'Sunday').length}
            </div>
            <p className="text-xs text-gray-600 mt-1">Holiday on weekends</p>
          </CardContent>
        </Card>
      </div>

      {/* Holidays List */}
      <Card>
        <CardHeader>
          <CardTitle>Holidays List</CardTitle>
          <CardDescription>
            All company holidays for the current year
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="text-gray-500">Loading holidays...</div>
            </div>
          ) : holidays.length === 0 ? (
            <div className="text-center py-8">
              <CalendarIcon className="w-12 h-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No holidays added yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {holidays.map(holiday => {
                const holidayDate = new Date(holiday.date)
                return (
                  <div
                    key={holiday.id}
                    className="flex items-start justify-between p-4 border rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-start gap-4 flex-1">
                      <div className="bg-blue-100 rounded-lg p-3">
                        <CalendarIcon className="w-6 h-6 text-blue-600" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-lg">{holiday.name}</h3>
                        <p className="text-sm text-gray-600 mt-1">
                          {holiday.description}
                        </p>
                        <div className="flex items-center gap-3 mt-2">
                          <Badge variant="outline">
                            {holidayDate.toLocaleDateString('en-US', {
                              weekday: 'long',
                              year: 'numeric',
                              month: 'long',
                              day: 'numeric'
                            })}
                          </Badge>
                          <Badge variant="secondary">
                            {holiday.dayOfWeek}
                          </Badge>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(holiday)}
                        className="gap-2"
                      >
                        <Edit2 className="w-4 h-4" />
                        Edit
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleDeleteHoliday(holiday.id)}
                        className="gap-2"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Holiday Modal */}
      <Dialog open={isAddModalOpen} onOpenChange={setIsAddModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Holiday</DialogTitle>
            <DialogDescription>
              Add a new company holiday. The day of the week will be calculated automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                value={formData.date}
                onChange={handleDateChange}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="name">Holiday Name</Label>
              <Input
                id="name"
                type="text"
                placeholder="e.g., New Year's Day"
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                placeholder="Describe the holiday..."
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="mt-1"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleAddHoliday}>Add Holiday</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Holiday Modal */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Holiday</DialogTitle>
            <DialogDescription>
              Update the holiday details. The day of the week will be updated automatically.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label htmlFor="edit-date">Date</Label>
              <Input
                id="edit-date"
                type="date"
                value={formData.date}
                onChange={handleDateChange}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="edit-name">Holiday Name</Label>
              <Input
                id="edit-name"
                type="text"
                placeholder="e.g., New Year's Day"
                value={formData.name}
                onChange={e => setFormData({ ...formData, name: e.target.value })}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                placeholder="Describe the holiday..."
                value={formData.description}
                onChange={e => setFormData({ ...formData, description: e.target.value })}
                className="mt-1"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleEditHoliday}>Update Holiday</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default HolidayManagement
