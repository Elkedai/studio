import { authPaths } from './paths'

/**
 * Invite and password-reset mails for Studio users: table-based HTML with inline styles (Outlook, Gmail) plus
 * plain text, in the style of the site's form mails. Preview locally in Mailpit.
 */
export interface AuthMailContent {
  purpose: 'invite' | 'reset'
  siteName: string
  /** Absolute link to <route>/wachtwoord-instellen#token=… (see `passwordLinkFor`) */
  link: string
  /** Name of the admin who sent the invite. */
  invitedBy?: string
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)

/** The set-password link. The token goes after `#`, which browsers never send to a server (no access logs, no Referer). */
export function passwordLinkFor(siteUrl: string, token: string, route = '/cms'): string {
  const url = new URL(authPaths(route).setPassword, siteUrl)
  url.hash = `token=${token}`
  return url.href
}

const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`

export function renderAuthMail({ purpose, siteName, link, invitedBy }: AuthMailContent): { subject: string, html: string, text: string } {
  const invite = purpose === 'invite'
  const subject = invite ? `Je bent uitgenodigd voor ${siteName}` : `Nieuw wachtwoord instellen voor ${siteName}`
  const heading = invite ? 'Welkom! Stel je wachtwoord in' : 'Nieuw wachtwoord instellen'
  const intro = invite
    ? `${invitedBy ? `${invitedBy} heeft je` : 'Je bent'} uitgenodigd om de website ${siteName} te beheren. Kies een wachtwoord om in te loggen.`
    : `Er is gevraagd om een nieuw wachtwoord voor je account op ${siteName}. Kies via de knop een nieuw wachtwoord.`
  const button = invite ? 'Wachtwoord instellen' : 'Nieuw wachtwoord kiezen'
  const validity = invite ? 'De link is 7 dagen geldig en werkt één keer.' : 'De link is 1 uur geldig en werkt één keer.'
  const why = invite
    ? 'Verwachtte je deze uitnodiging niet? Dan kun je deze e-mail negeren.'
    : 'Heb je dit niet zelf gevraagd? Dan kun je deze e-mail negeren; je wachtwoord blijft hetzelfde.'

  const text = [heading, '', intro, '', `${button}: ${link}`, '', validity, '', '—', why].join('\n')

  const html = `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;">
  <div style="display:none;max-height:0;overflow:hidden;">${escapeHtml(intro)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:${FONT};">
          <tr>
            <td style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:36px 32px;">
              <p style="margin:0 0 24px;text-align:center;font-size:18px;line-height:24px;font-weight:700;color:#111827;">${escapeHtml(siteName)}</p>
              <h1 style="margin:0;text-align:center;font-size:22px;line-height:30px;font-weight:600;color:#171717;">${escapeHtml(heading)}</h1>
              <p style="margin:12px 0 0;text-align:center;font-size:15px;line-height:24px;color:#525252;">${escapeHtml(intro)}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
                <tr>
                  <td align="center" bgcolor="#171717" style="border-radius:8px;background:#171717;">
                    <a href="${escapeHtml(link)}" style="display:block;padding:13px 20px;font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${escapeHtml(button)}</a>
                  </td>
                </tr>
              </table>
              <p style="margin:16px 0 0;text-align:center;font-size:13px;line-height:20px;color:#6b7280;">${escapeHtml(validity)}</p>
              <p style="margin:12px 0 0;text-align:center;font-size:13px;line-height:20px;color:#6b7280;word-break:break-all;">Werkt de knop niet? Kopieer deze link: ${escapeHtml(link)}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 24px 0;font-size:12px;line-height:19px;color:#71717a;">${escapeHtml(why)}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`

  return { subject, html, text }
}

/** Mail with the 6-digit login code (second step after the password), valid for 10 minutes. */
export function renderCodeMail({ siteName, code }: { siteName: string, code: string }): { subject: string, html: string, text: string } {
  const subject = `${code} is je inlogcode voor ${siteName}`
  const intro = `Vul deze code in om in te loggen op ${siteName}. De code is 10 minuten geldig.`
  const why = 'Probeerde je niet in te loggen? Dan kent iemand anders je wachtwoord: kies via "Wachtwoord vergeten" een nieuw wachtwoord.'
  const text = ['Je inlogcode', '', intro, '', code, '', '—', why].join('\n')
  const html = `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:${FONT};">
          <tr>
            <td style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:36px 32px;">
              <p style="margin:0 0 24px;text-align:center;font-size:18px;line-height:24px;font-weight:700;color:#111827;">${escapeHtml(siteName)}</p>
              <h1 style="margin:0;text-align:center;font-size:22px;line-height:30px;font-weight:600;color:#171717;">Je inlogcode</h1>
              <p style="margin:12px 0 0;text-align:center;font-size:15px;line-height:24px;color:#525252;">${escapeHtml(intro)}</p>
              <p style="margin:24px 0 0;text-align:center;font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;color:#171717;font-family:ui-monospace,Menlo,Consolas,monospace;">${escapeHtml(code)}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 24px 0;font-size:12px;line-height:19px;color:#71717a;">${escapeHtml(why)}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
  return { subject, html, text }
}

/** After a password change in Studio → Mijn account: a warning in case someone else did it. */
export function renderPasswordChangedMail({ siteName }: { siteName: string }): { subject: string, html: string, text: string } {
  const subject = `Je wachtwoord is gewijzigd voor ${siteName}`
  const intro = `Je wachtwoord voor ${siteName} is zojuist gewijzigd. Je bent op je andere apparaten uitgelogd.`
  const why = 'Heb je dit niet zelf gedaan? Kies dan meteen via "Wachtwoord vergeten" een nieuw wachtwoord en laat het je beheerder weten.'
  const text = ['Wachtwoord gewijzigd', '', intro, '', '—', why].join('\n')
  const html = `<!DOCTYPE html>
<html lang="nl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;">
    <tr>
      <td align="center" style="padding:40px 16px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:${FONT};">
          <tr>
            <td style="background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:36px 32px;">
              <p style="margin:0 0 24px;text-align:center;font-size:18px;line-height:24px;font-weight:700;color:#111827;">${escapeHtml(siteName)}</p>
              <h1 style="margin:0;text-align:center;font-size:22px;line-height:30px;font-weight:600;color:#171717;">Wachtwoord gewijzigd</h1>
              <p style="margin:12px 0 0;text-align:center;font-size:15px;line-height:24px;color:#525252;">${escapeHtml(intro)}</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 24px 0;font-size:12px;line-height:19px;color:#71717a;">${escapeHtml(why)}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
  return { subject, html, text }
}
