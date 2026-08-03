import { createServerSupabaseClient } from '@/lib/supabase/server'

export interface AppointmentData {
  customerId: string
  conversationId: string
  title: string
  appointmentDate: string
  startTime: string
  endTime: string
  notes?: string
}

export class AppointmentService {
  /**
   * Create a new appointment
   */
  async createAppointment(userId: string, appointmentData: AppointmentData): Promise<any> {
    const supabase = await createServerSupabaseClient()

    // Check for double booking
    const hasConflict = await this.checkAvailability(
      userId,
      appointmentData.appointmentDate,
      appointmentData.startTime,
      appointmentData.endTime
    )

    if (hasConflict) {
      throw new Error('This time slot is already booked')
    }

    const { data: appointment, error } = await supabase
      .from('appointments')
      .insert({
        user_id: userId,
        customer_id: appointmentData.customerId,
        conversation_id: appointmentData.conversationId,
        title: appointmentData.title,
        appointment_date: appointmentData.appointmentDate,
        start_time: appointmentData.startTime,
        end_time: appointmentData.endTime,
        status: 'scheduled',
        notes: appointmentData.notes,
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create appointment: ${error.message}`)
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: appointmentData.conversationId,
      user_id: userId,
      activity_type: 'appointment_created',
      description: `Appointment created: ${appointmentData.title}`,
      actor_type: 'system',
    })

    return appointment
  }

  /**
   * Update appointment
   */
  async updateAppointment(userId: string, appointmentId: string, updates: any): Promise<any> {
    const supabase = await createServerSupabaseClient()

    // If updating date/time, check for conflicts
    if (updates.appointment_date || updates.start_time || updates.end_time) {
      const { data: existing } = await supabase
        .from('appointments')
        .select('appointment_date, start_time, end_time')
        .eq('id', appointmentId)
        .single()

      if (!existing) {
        throw new Error('Appointment not found')
      }

      const appointmentDate = updates.appointment_date || existing.appointment_date
      const startTime = updates.start_time || existing.start_time
      const endTime = updates.end_time || existing.end_time

      const hasConflict = await this.checkAvailability(
        userId,
        appointmentDate,
        startTime,
        endTime,
        appointmentId
      )

      if (hasConflict) {
        throw new Error('This time slot conflicts with another appointment')
      }
    }

    const { data: appointment, error } = await supabase
      .from('appointments')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', appointmentId)
      .eq('user_id', userId)
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to update appointment: ${error.message}`)
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: appointment.conversation_id,
      user_id: userId,
      activity_type: 'appointment_updated',
      description: `Appointment updated: ${appointment.title}`,
      actor_type: 'human',
    })

    return appointment
  }

  /**
   * Get appointments for a user
   */
  async getAppointments(userId: string, page: number = 1, limit: number = 20): Promise<any> {
    const supabase = await createServerSupabaseClient()
    const from = (page - 1) * limit
    const to = from + limit - 1

    const { data: appointments, error, count } = await supabase
      .from('appointments')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*)
      `, { count: 'exact' })
      .eq('user_id', userId)
      .order('appointment_date', { ascending: false })
      .order('start_time', { ascending: false })
      .range(from, to)

    if (error) {
      throw new Error(`Failed to fetch appointments: ${error.message}`)
    }

    return {
      appointments,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    }
  }

  /**
   * Get appointment by ID
   */
  async getAppointment(userId: string, appointmentId: string): Promise<any> {
    const supabase = await createServerSupabaseClient()

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*)
      `)
      .eq('id', appointmentId)
      .eq('user_id', userId)
      .single()

    if (error) {
      throw new Error('Appointment not found')
    }

    return appointment
  }

  /**
   * Delete appointment
   */
  async deleteAppointment(userId: string, appointmentId: string): Promise<void> {
    const supabase = await createServerSupabaseClient()

    // Get appointment details for logging
    const { data: appointment } = await supabase
      .from('appointments')
      .select('conversation_id, title')
      .eq('id', appointmentId)
      .single()

    const { error } = await supabase
      .from('appointments')
      .delete()
      .eq('id', appointmentId)
      .eq('user_id', userId)

    if (error) {
      throw new Error(`Failed to delete appointment: ${error.message}`)
    }

    // Log activity
    if (appointment) {
      await supabase.from('conversation_activity').insert({
        conversation_id: appointment.conversation_id,
        user_id: userId,
        activity_type: 'appointment_updated',
        description: `Appointment deleted: ${appointment.title}`,
        actor_type: 'human',
      })
    }
  }

  /**
   * Check availability for a time slot
   */
  private async checkAvailability(
    userId: string,
    date: string,
    startTime: string,
    endTime: string,
    excludeAppointmentId?: string
  ): Promise<boolean> {
    const supabase = await createServerSupabaseClient()

    let query = supabase
      .from('appointments')
      .select('id')
      .eq('user_id', userId)
      .eq('appointment_date', date)
      .eq('status', 'scheduled')
      .or(`and(start_time.lte.${startTime},end_time.gte.${startTime}),and(start_time.lte.${endTime},end_time.gte.${endTime})`)

    if (excludeAppointmentId) {
      query = query.neq('id', excludeAppointmentId)
    }

    const { data: conflicts } = await query

    return (conflicts?.length || 0) > 0
  }

  /**
   * Get available time slots for a date
   */
  async getAvailableSlots(userId: string, date: string, durationMinutes: number = 60): Promise<string[]> {
    const supabase = await createServerSupabaseClient()

    // Get business hours config
    const { data: settings } = await supabase
      .from('business_settings')
      .select('business_hours_config')
      .eq('user_id', userId)
      .single()

    // Default business hours: 9 AM to 5 PM
    const businessHours = settings?.business_hours_config || {
      start: '09:00',
      end: '17:00',
      days: [1, 2, 3, 4, 5], // Monday to Friday
    }

    // Check if date is a business day
    const dateObj = new Date(date)
    const dayOfWeek = dateObj.getDay()
    if (!businessHours.days.includes(dayOfWeek)) {
      return []
    }

    // Get existing appointments for the day
    const { data: appointments } = await supabase
      .from('appointments')
      .select('start_time, end_time')
      .eq('user_id', userId)
      .eq('appointment_date', date)
      .eq('status', 'scheduled')

    // Generate available slots
    const slots: string[] = []
    const startHour = parseInt(businessHours.start.split(':')[0])
    const startMinute = parseInt(businessHours.start.split(':')[1])
    const endHour = parseInt(businessHours.end.split(':')[0])
    const endMinute = parseInt(businessHours.end.split(':')[1])

    let currentTime = startHour * 60 + startMinute
    const endTime = endHour * 60 + endMinute

    while (currentTime + durationMinutes <= endTime) {
      const slotStart = this.minutesToTime(currentTime)
      const slotEnd = this.minutesToTime(currentTime + durationMinutes)

      // Check if slot conflicts with existing appointments
      const hasConflict = appointments?.some((apt: any) => {
        const aptStart = this.timeToMinutes(apt.start_time)
        const aptEnd = this.timeToMinutes(apt.end_time)
        const slotStartMins = currentTime
        const slotEndMins = currentTime + durationMinutes

        return (slotStartMins < aptEnd && slotEndMins > aptStart)
      })

      if (!hasConflict) {
        slots.push(`${slotStart}-${slotEnd}`)
      }

      currentTime += 30 // 30-minute intervals
    }

    return slots
  }

  /**
   * Extract appointment intent from AI response
   */
  extractAppointmentFromAIResponse(aiResponse: any): { title: string; date?: string; time?: string } | null {
    if (!aiResponse.should_book_appointment) {
      return null
    }

    // Extract appointment details from collected customer data or response
    return {
      title: 'Appointment',
      // AI should provide date and time in the reply or collected data
    }
  }

  private minutesToTime(minutes: number): string {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}`
  }

  private timeToMinutes(time: string): number {
    const [hours, minutes] = time.split(':').map(Number)
    return hours * 60 + minutes
  }
}