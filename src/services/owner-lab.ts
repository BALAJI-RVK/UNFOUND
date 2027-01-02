import { getSupabaseClient } from '../lib/supabase'
import { z } from '../lib/validation'
function client() {
  const value = getSupabaseClient()
  if (!value) throw new Error('Test service unavailable.')
  return value
}
export const ownerLab = {
  enter: async () => {
    const { data, error } = await client().rpc('enter_owner_lab')
    if (error || !data) throw new Error('Test access is unavailable.')
    return data
  },
  participant: async (email: string, enabled: boolean) => {
    const { error } = await client().rpc('set_owner_lab_participant', { p_email: email, p_enabled: enabled })
    if (error) throw new Error('Participant could not be updated. Check their verified account.')
  },
  remove: async (id: string) => {
    const { data, error } = await client().functions.invoke('image-service/cleanup-lab', { body: { id } })
    if (error || !data?.removed) throw new Error('Test treasure could not be removed.')
    return Boolean(data.cleanupPending)
  },
  inventory: async (offset: number) => {
    const { data, error } = await client().rpc('owner_lab_inventory', { p_offset: offset })
    if (error) throw new Error('Test inventory unavailable.')
    return z.array(z.object({ id: z.string().uuid(), title: z.string(), state: z.string() })).parse(data)
  },
}
