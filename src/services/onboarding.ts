import { z } from 'zod'
import { getSupabaseClient } from '../lib/supabase'
import type { AccessFields } from './onboarding-model'
export type { AccessFields } from './onboarding-model'

const requestSchema = z.object({
  id: z.string().uuid(), full_name: z.string(), email: z.string(), student_id: z.string(),
  status: z.enum(['pending', 'approved', 'rejected']),
  delivery: z.enum(['none', 'sending', 'accepted', 'failed', 'existing_account']),
  activated: z.boolean(), created_at: z.string(), last_attempt_at: z.string().nullable(),
})
const studentSchema = z.object({
  user_id: z.string().uuid(), display_name: z.string(), email: z.string(), student_id: z.string().nullable(),
  status: z.enum(['pending', 'verified', 'suspended']), admin: z.boolean(),
})
export type AccessRequest = z.infer<typeof requestSchema>
export type Student = z.infer<typeof studentSchema>

function client() {
  const value = getSupabaseClient()
  if (!value) throw new Error('Service unavailable.')
  return value
}
async function invoke(action: 'request' | 'invite', body: object) {
  const { data, error } = await client().functions.invoke(`onboarding/${action}`, { body })
  if (error || !data) {
    const status = error && 'context' in error && error.context instanceof Response ? error.context.status : 0
    throw new Error(status === 429 ? 'Too many attempts. Try again later.' : action === 'invite'
      ? 'Invitation could not be completed. Check the status and retry after one minute.'
      : 'Request could not be submitted. Check your details and connection.')
  }
  return data as { received?: boolean; delivery?: string }
}
async function checked<T>(operation: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  const { data, error } = await operation
  if (error) throw new Error('The operation could not be completed. Check access and retry.')
  return data
}
export const onboarding = {
  request: (fields: AccessFields) => invoke('request', fields),
  requests: async (campus: string, offset: number) => z.array(requestSchema).parse(await checked(
    client().rpc('admin_access_requests', { p_campus: campus, p_offset: offset }))),
  students: async (campus: string, offset: number) => z.array(studentSchema).parse(await checked(
    client().rpc('admin_student_list', { p_campus: campus, p_offset: offset }))),
  create: (campus: string, fields: AccessFields) => checked(client().rpc('admin_create_invitation', {
    p_campus: campus, p_name: fields.name, p_email: fields.email, p_student: fields.student,
  })),
  invite: (campus: string, id: string) => invoke('invite', { campus, id }),
  reject: (campus: string, id: string) => checked(client().rpc('admin_reject_access', { p_campus: campus, p_id: id })),
  suspend: (campus: string, id: string) => checked(client().rpc('admin_suspend_student', { p_campus: campus, p_user: id })),
}
