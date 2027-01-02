import { z } from 'zod'

// Avoid Zod's runtime code-generation probe under the production CSP.
z.config({ jitless: true })
export { z }
