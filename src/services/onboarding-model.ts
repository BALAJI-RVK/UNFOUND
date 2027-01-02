import { z } from '../lib/validation.ts'

export const accessFieldsSchema = z.object({
  name: z.string().trim().min(2).max(80).refine(value => !/\p{Cc}/u.test(value)),
  email: z.email().max(254).transform(value => value.toLowerCase()),
  student: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9._/-]{2,39}$/),
})
export type AccessFields = z.infer<typeof accessFieldsSchema>
