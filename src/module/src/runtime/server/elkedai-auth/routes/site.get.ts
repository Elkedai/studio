import { defineEventHandler } from 'h3'
import { siteName } from '../utils'

/** Site name for the login pages (public: it is on the site anyway; not cached, see the route rules). */
export default defineEventHandler(async event => ({ name: await siteName(event) }))
