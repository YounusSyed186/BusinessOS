import { createServiceSupabaseClient } from '@/lib/supabase/server'

export interface AppointmentData {
  customerId: string
  conversationId: string
  title: string
  appointmentDate: string
  startTime: string
  endTime: string
  customerName: string; customerPhone: string; customerEmail?: string; serviceId?: string; planId?: string
  appointmentType: 'consultation'|'discovery_call'|'project_discussion'|'support'|'follow_up'|'other'
  meetingMode: 'online'|'phone'|'in_person'; timezone:string; requirementSummary:string; chatSummary?:string
  confirmationMessageId?:string; requestedServiceName?:string; customerNotes?:string
  idempotencyKey?:string
}

export class AppointmentService {
  /**
   * Create a new appointment
   */
  async createAppointment(userId: string | undefined, appointmentData: AppointmentData): Promise<any> {
    const supabase = await createServiceSupabaseClient()
    if(appointmentData.idempotencyKey){const {data:existing}=await supabase.from('appointments').select('*').eq('idempotency_key',appointmentData.idempotencyKey).maybeSingle();if(existing)return existing}

    // Check for double booking
    const availability = await this.validateAvailability(
      userId,
      appointmentData.appointmentDate,
      appointmentData.startTime,
      appointmentData.endTime
    )

    if (!availability.available) throw new Error(`${availability.reason}. Available alternatives: ${availability.alternatives.join(', ')||'none that day'}`)

    const { data: appointment, error } = await supabase
      .from('appointments')
      .insert({
        created_by: userId || null,
        updated_by: userId || null,
        customer_id: appointmentData.customerId,
        conversation_id: appointmentData.conversationId,
        title: appointmentData.title,
        customer_name:appointmentData.customerName,customer_phone:appointmentData.customerPhone,customer_email:appointmentData.customerEmail||null,
        service_id:appointmentData.serviceId||null,plan_id:appointmentData.planId||null,appointment_type:appointmentData.appointmentType,meeting_mode:appointmentData.meetingMode,
        timezone:appointmentData.timezone,requirement_summary:appointmentData.requirementSummary,chat_summary:appointmentData.chatSummary||null,
        confirmation_message_id:appointmentData.confirmationMessageId||null,requested_service_name:appointmentData.requestedServiceName||null,customer_notes:appointmentData.customerNotes||null,
        idempotency_key:appointmentData.idempotencyKey||null,
        appointment_date: appointmentData.appointmentDate,
        start_time: appointmentData.startTime,
        end_time: appointmentData.endTime,
        status: 'confirmed', confirmed_at:new Date().toISOString(),
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create appointment: ${error.message}`)
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: appointmentData.conversationId,
      actor_user_id: userId || null,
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
    const supabase = await createServiceSupabaseClient()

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

      const availability = await this.validateAvailability(
        userId,
        appointmentDate,
        startTime,
        endTime,
        appointmentId
      )

      if (!availability.available) {
        throw new Error('This time slot conflicts with another appointment')
      }
    }

    const { data: appointment, error } = await supabase
      .from('appointments')
      .update({
        ...updates,
        updated_by: userId,
        updated_at: new Date().toISOString(),
      })
      .eq('id', appointmentId)
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to update appointment: ${error.message}`)
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: appointment.conversation_id,
      actor_user_id: userId,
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
    const supabase = await createServiceSupabaseClient()
    const from = (page - 1) * limit
    const to = from + limit - 1

    const { data: appointments, error, count } = await supabase
      .from('appointments')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*)
      `, { count: 'exact' })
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
    const supabase = await createServiceSupabaseClient()

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*)
      `)
      .eq('id', appointmentId)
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
    const supabase = await createServiceSupabaseClient()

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

    if (error) {
      throw new Error(`Failed to delete appointment: ${error.message}`)
    }

    // Log activity
    if (appointment) {
      await supabase.from('conversation_activity').insert({
        conversation_id: appointment.conversation_id,
        actor_user_id: userId,
        activity_type: 'appointment_updated',
        description: `Appointment deleted: ${appointment.title}`,
        actor_type: 'human',
      })
    }
  }

  /**
   * Check availability for a time slot
   */
  async validateAvailability(
    userId: string | undefined,
    date: string,
    startTime: string,
    endTime: string,
    excludeAppointmentId?: string
  ): Promise<{available:boolean;reason:string;alternatives:string[]}> {
    const supabase = await createServiceSupabaseClient()

    const today=new Date(); today.setHours(0,0,0,0); const requested=new Date(`${date}T00:00:00`)
    if(Number.isNaN(requested.valueOf())||requested<today) return {available:false,reason:'Appointments cannot be booked in the past',alternatives:[]}
    const [{data:hours},{data:closure}]=await Promise.all([
      supabase.from('business_hours').select('is_open,opens_at,closes_at').eq('day_of_week',requested.getDay()).maybeSingle(),
      supabase.from('business_closures').select('is_full_day,opens_at,closes_at').eq('closure_date',date).maybeSingle(),
    ])
    if(closure?.is_full_day) return {available:false,reason:'The business is closed on this date',alternatives:[]}
    const opens=closure?.opens_at||hours?.opens_at, closes=closure?.closes_at||hours?.closes_at
    if(!hours?.is_open||!opens||!closes) return {available:false,reason:'The business is closed on this day',alternatives:[]}
    if(startTime<opens||endTime>closes) return {available:false,reason:'The requested time is outside business hours',alternatives:await this.getAvailableSlots(userId||'',date,this.timeToMinutes(endTime)-this.timeToMinutes(startTime))}

    let query = supabase
      .from('appointments')
      .select('id')
      .eq('appointment_date', date)
      .in('status', ['pending','confirmed','rescheduled'])
      .lt('start_time',endTime).gt('end_time',startTime)

    if (excludeAppointmentId) {
      query = query.neq('id', excludeAppointmentId)
    }

    const { data: conflicts } = await query

    const available=(conflicts?.length||0)===0
    return {available,reason:available?'Available':'This time slot conflicts with another appointment',alternatives:available?[]:await this.getAvailableSlots(userId||'',date,this.timeToMinutes(endTime)-this.timeToMinutes(startTime))}
  }

  /**
   * Get available time slots for a date
   */
  async getAvailableSlots(userId: string, date: string, durationMinutes: number = 60): Promise<string[]> {
    const supabase = await createServiceSupabaseClient()

    const dateObj = new Date(date)
    const dayOfWeek = dateObj.getDay()
    const [{data:hours},{data:closure}]=await Promise.all([supabase.from('business_hours').select('*').eq('day_of_week',dayOfWeek).maybeSingle(),supabase.from('business_closures').select('*').eq('closure_date',date).maybeSingle()])
    if (!hours?.is_open||closure?.is_full_day) {
      return []
    }

    // Get existing appointments for the day
    const { data: appointments } = await supabase
      .from('appointments')
      .select('start_time, end_time')
      .eq('appointment_date', date)
      .in('status', ['pending','confirmed','rescheduled'])

    // Generate available slots
    const slots: string[] = []
    const opening=closure?.opens_at||hours.opens_at, closing=closure?.closes_at||hours.closes_at
    const startHour = parseInt(opening.split(':')[0]), startMinute=parseInt(opening.split(':')[1])
    const endHour = parseInt(closing.split(':')[0]), endMinute=parseInt(closing.split(':')[1])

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
