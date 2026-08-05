import {normalizeAppointmentTime,resolveAppointmentDate} from '@/lib/services/ai/controlled-tools.service'
import {appointmentDraftSchema,confirmAppointmentToolSchema} from '@/lib/utils/validation'
describe('controlled appointment tools',()=>{
 const monday=new Date('2026-08-03T10:00:00Z')
 test('resolves relative dates deterministically',()=>{expect(resolveAppointmentDate('tomorrow',monday)).toBe('2026-08-04');expect(resolveAppointmentDate('Friday',monday)).toBe('2026-08-07');expect(resolveAppointmentDate('next Monday',monday)).toBe('2026-08-10')})
 test('normalizes customer times',()=>{expect(normalizeAppointmentTime('3 PM')).toBe('15:00');expect(normalizeAppointmentTime('9:30 am')).toBe('09:30');expect(()=>normalizeAppointmentTime('sometime later')).toThrow('valid appointment time')})
 test('rejects unrestricted draft fields and false confirmation',()=>{expect(()=>appointmentDraftSchema.parse({status:'confirmed'})).toThrow();expect(()=>confirmAppointmentToolSchema.parse({confirmed:false})).toThrow();expect(confirmAppointmentToolSchema.parse({confirmed:true})).toEqual({confirmed:true})})
})
