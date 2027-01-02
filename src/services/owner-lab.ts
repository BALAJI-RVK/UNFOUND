import { getSupabaseClient } from '../lib/supabase'
import { z } from '../lib/validation'
function client() {
  const value = getSupabaseClient()
  if (!value) throw new Error('Test service unavailable.')
  return value
}
export const ownerLab = {
  createBuilding: async (name: string, point: [number, number]) => {
    const { data, error } = await client().rpc('create_owner_lab_building', { p_name: name, p_lon: point[0], p_lat: point[1] })
    if (error || !data) throw new Error('Building could not be created. Check the name and test location.')
    return data
  },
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
