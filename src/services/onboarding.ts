import { z } from '../lib/validation.ts'
import { getSupabaseClient } from '../lib/supabase'
import type { AccessFields } from './onboarding-model'
export type { AccessFields } from './onboarding-model'

const requestSchema = z.object({
  id: z.string().uuid(), full_name: z.string(), email: z.string(), student_id: z.string(),
  status: z.enum(['pending', 'approved', 'rejected']),
  verification_status: z.enum(['unreviewed', 'additional_required', 'verified']),
  verification_source: z.enum(['manual', 'directory']).nullable(),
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
async function submitRequest(body: object) {
  const { data, error } = await client().functions.invoke('onboarding/request', { body })
  if (error || !data) {
    const status = error && 'context' in error && error.context instanceof Response ? error.context.status : 0
    throw new Error(status === 429 ? 'Too many attempts. Try again later.'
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
  request: (fields: AccessFields) => submitRequest(fields),
  requests: async (campus: string, offset: number) => z.array(requestSchema).parse(await checked(
    client().rpc('admin_access_requests', { p_campus: campus, p_offset: offset }))),
  students: async (campus: string, offset: number) => z.array(studentSchema).parse(await checked(
    client().rpc('admin_student_list', { p_campus: campus, p_offset: offset }))),
  create: (campus: string, fields: AccessFields) => checked(client().rpc('admin_create_invitation', {
    p_campus: campus, p_name: fields.name, p_email: fields.email, p_student: fields.student,
  })),
  reject: (campus: string, id: string) => checked(client().rpc('admin_reject_access', { p_campus: campus, p_id: id })),
  review: (campus: string, id: string, status: 'verified' | 'additional_required', source: 'manual' | 'directory' = 'manual') =>
    checked(client().rpc('admin_review_student', { p_campus: campus, p_request: id, p_status: status,
      p_source: source, p_attested: status === 'verified' })),
  approveExisting: (campus: string, id: string) => checked(client().rpc('admin_approve_existing_creator', { p_campus: campus, p_request: id })),
  requestCreator: (campus: string, student: string) => checked(client().rpc('request_creator_access', { p_campus: campus, p_student: student })),
  myAccess: async (campus: string) => z.enum(['not_requested','pending','additional_required','approved','rejected','suspended'])
    .parse(await checked(client().rpc('my_creator_access', { p_campus: campus }))),
  suspend: (campus: string, id: string) => checked(client().rpc('admin_suspend_student', { p_campus: campus, p_user: id })),
}
