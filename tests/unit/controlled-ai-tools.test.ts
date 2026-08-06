import {normalizeAppointmentTime,resolveAppointmentDate} from '@/lib/services/ai/controlled-tools.service'
import {appointmentDraftSchema} from '@/lib/utils/validation'
import {extractAppointmentDetailsHeuristically} from '@/lib/services/ai/ai-message.processor'

describe('controlled appointment tools',()=>{
 const monday=new Date('2026-08-03T10:00:00Z')
 test('resolves relative dates deterministically',()=>{expect(resolveAppointmentDate('tomorrow',monday)).toBe('2026-08-04');expect(resolveAppointmentDate('Friday',monday)).toBe('2026-08-07');expect(resolveAppointmentDate('next Monday',monday)).toBe('2026-08-10')})
 test('normalizes customer times',()=>{expect(normalizeAppointmentTime('3 PM')).toBe('15:00');expect(normalizeAppointmentTime('9:30 am')).toBe('09:30');expect(()=>normalizeAppointmentTime('sometime later')).toThrow('valid appointment time')})
 test('keeps email optional and rejects unrestricted draft fields',()=>{expect(appointmentDraftSchema.parse({})).toEqual({});expect(appointmentDraftSchema.parse({customer_email:'rahul@example.com'})).toEqual({customer_email:'rahul@example.com'});expect(()=>appointmentDraftSchema.parse({customer_email:'not-an-email'})).toThrow();expect(()=>appointmentDraftSchema.parse({status:'confirmed'})).toThrow()})

 test('extracts appointment details heuristically from messages', () => {
   const userMessage = "so i want to build and ecommers website for my leather business arrange and appointment tommorw afternoon at 5 pm my number is 6304898428"
   const assistantReply = "📅 Appointment arranged for tomorrow at 5 pm. I'll have our team ready to discuss your e-commerce website for your leather business."
   const details = extractAppointmentDetailsHeuristically(userMessage, assistantReply)
   
   expect(details.preferred_date).toBe('tomorrow')
   expect(details.preferred_time).toBe('5 pm')
   expect(details.requested_service_name).toBe('Web Development')
   expect(details.requirement_summary).toBe('build and ecommers website for my leather business')
 })
})
