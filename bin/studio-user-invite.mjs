#!/usr/bin/env node
/**
 * Elkedai fork (`studio.elkedai.auth`): give a project its first Studio account (or any account), without logging in.
 * Stores the user in .data/auth (same folder as the server; production: the shared folder) and mails an invite link
 * (7 days, single use) with which the user chooses a password.
 *
 *   Local (ddev, mail in Mailpit):  ddev exec npx studio-user-invite --email jan@klant.nl --name "Jan" --role admin
 *   Production (in the release):    node --env-file=.env node_modules/nuxt-studio/bin/studio-user-invite.mjs --email …
 *
 * Options: --email (required), --name, --role admin|editor (default admin), --site "Site name", --route /cms.
 * Site name: --site, else `siteName` in content/settings.yml when that file exists, else "Website".
 * Env: NUXT_SITE_URL (link; locally DDEV_PRIMARY_URL), NUXT_SMTP_* (mail; locally Mailpit when unset).
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { load } from 'js-yaml'
import nodemailer from 'nodemailer'
import { createStorage } from 'unstorage'
import fsDriver from 'unstorage/drivers/fs'
import { createToken, getUser, normalizeEmail, saveUser, userStatus } from '../dist/module/runtime/auth/store.js'
import { passwordLinkFor, renderAuthMail } from '../dist/module/runtime/auth/mail-templates.js'
import { isValidEmail } from '../dist/module/runtime/auth/email.js'

function fail(message) {
  console.error(`✖ ${message}`)
  process.exit(1)
}

const { values } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string', default: '' },
    role: { type: 'string', default: 'admin' },
    site: { type: 'string' },
    route: { type: 'string', default: '/cms' },
  },
})

// Run as the server's own user: files written as root could not be changed by the server afterwards.
if (process.getuid?.() === 0) fail('Niet als root draaien: gebruik de gebruiker waaronder de site draait.')
const email = normalizeEmail(values.email ?? '')
if (!isValidEmail(email)) fail('Geef een geldig e-mailadres: --email jan@klant.nl')
if (values.role !== 'admin' && values.role !== 'editor') fail('--role is admin of editor')

const local = !process.env.NUXT_SMTP_HOST && process.env.NODE_ENV !== 'production'
const siteUrl = process.env.NUXT_SITE_URL || process.env.DDEV_PRIMARY_URL
if (!siteUrl) fail('NUXT_SITE_URL ontbreekt (de link in de mail wijst daarheen)')
if (!local && (!process.env.NUXT_SMTP_HOST || !process.env.NUXT_SMTP_FROM)) fail('NUXT_SMTP_HOST / NUXT_SMTP_FROM ontbreken')

function siteNameFromSettings() {
  const file = resolve(process.cwd(), 'content/settings.yml')
  if (!existsSync(file)) return undefined
  const settings = load(readFileSync(file, 'utf8'))
  return typeof settings?.siteName === 'string' ? settings.siteName : undefined
}

const storage = createStorage({ driver: fsDriver({ base: resolve(process.cwd(), '.data/auth') }) })
const existing = await getUser(storage, email)
if (existing && userStatus(existing) === 'active') fail(`${email} heeft al een wachtwoord; laat de gebruiker "Wachtwoord vergeten" gebruiken.`)

await saveUser(storage, existing ?? {
  email,
  name: values.name.trim(),
  role: values.role,
  sessionVersion: 0,
  createdAt: new Date().toISOString(),
  invitedBy: 'Elkedai',
})
const token = await createToken(storage, email, 'invite')

const siteName = values.site || siteNameFromSettings() || 'Website'
const link = passwordLinkFor(siteUrl, token, values.route)
const { subject, html, text } = renderAuthMail({ purpose: 'invite', siteName, link, invitedBy: 'Elkedai' })

const transporter = local
  ? nodemailer.createTransport({ host: 'localhost', port: 1025 })
  : nodemailer.createTransport({
      host: process.env.NUXT_SMTP_HOST,
      port: Number(process.env.NUXT_SMTP_PORT || 587),
      secure: process.env.NUXT_SMTP_SECURE === 'true',
      auth: process.env.NUXT_SMTP_USER ? { user: process.env.NUXT_SMTP_USER, pass: process.env.NUXT_SMTP_PASS } : undefined,
    })
await transporter.sendMail({ from: process.env.NUXT_SMTP_FROM || 'Website <noreply@example.test>', to: email, subject, html, text })

console.log(`✔ Uitnodiging verstuurd naar ${email} (${existing ? 'opnieuw, ' : ''}rol ${existing?.role ?? values.role}, link 7 dagen geldig).`)
