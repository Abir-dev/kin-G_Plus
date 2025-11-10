const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5001/api'

function authHeaders() {
  const token = localStorage.getItem('hrms_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

// Get all holidays
export async function getHolidays() {
  const res = await fetch(`${API_URL}/holidays`, {
    method: 'GET',
    credentials: 'include',
    headers: { ...authHeaders() }
  })
  if (!res.ok) throw new Error('Failed to fetch holidays')
  return res.json()
}

// Get holidays by date range
export async function getHolidaysByDateRange(startDate: string, endDate: string) {
  const params = new URLSearchParams({
    startDate,
    endDate
  })
  const res = await fetch(`${API_URL}/holidays/range?${params}`, {
    method: 'GET',
    credentials: 'include',
    headers: { ...authHeaders() }
  })
  if (!res.ok) throw new Error('Failed to fetch holidays')
  return res.json()
}

// Get a specific holiday
export async function getHolidayById(id: string) {
  const res = await fetch(`${API_URL}/holidays/${id}`, {
    method: 'GET',
    credentials: 'include',
    headers: { ...authHeaders() }
  })
  if (!res.ok) throw new Error('Failed to fetch holiday')
  return res.json()
}

// Create a new holiday (Admin only)
export async function createHoliday(holidayData: {
  date: string
  name: string
  description: string
}) {
  const res = await fetch(`${API_URL}/holidays`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders()
    },
    body: JSON.stringify(holidayData)
  })
  if (!res.ok) {
    const error = await res.json()
    throw new Error(error.error || 'Failed to create holiday')
  }
  return res.json()
}

// Update a holiday (Admin only)
export async function updateHoliday(
  id: string,
  holidayData: {
    date?: string
    name?: string
    description?: string
  }
) {
  const res = await fetch(`${API_URL}/holidays/${id}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders()
    },
    body: JSON.stringify(holidayData)
  })
  if (!res.ok) {
    const error = await res.json()
    throw new Error(error.error || 'Failed to update holiday')
  }
  return res.json()
}

// Delete a holiday (Admin only)
export async function deleteHoliday(id: string) {
  const res = await fetch(`${API_URL}/holidays/${id}`, {
    method: 'DELETE',
    credentials: 'include',
    headers: { ...authHeaders() }
  })
  if (!res.ok) {
    const error = await res.json()
    throw new Error(error.error || 'Failed to delete holiday')
  }
  return res.json()
}
