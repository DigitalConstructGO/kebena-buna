/**
 * The SMTP connection every email goes out on (the outbox sender, `jobs/sendMessages.ts`).
 *
 * Set up from `SMTP_HOST`, `SMTP_PORT`, `SMTP_EMAIL` and `SMTP_PASSWORD` — the four a cPanel
 * mailbox gives you — or from one `SMTP_URL`. Separate fields are the default because a password
 * with `@`, `/` or `#` in it has to be percent-encoded inside a URL, and nobody remembers to.
 */
import nodemailer, { type Transporter } from 'nodemailer';
import {
	SMTP_EMAIL,
	SMTP_FROM,
	SMTP_HOST,
	SMTP_PASSWORD,
	SMTP_PORT,
	SMTP_URL
} from '$app/env/private';

/** Who every email is from: `SMTP_FROM`, else the signed-in mailbox under the museum's name. */
export const mailFrom = SMTP_FROM ?? (SMTP_EMAIL ? `Kebena Coffee <${SMTP_EMAIL}>` : undefined);

let transport: Transporter | undefined;

/** The connection, opened on first use and kept; or why there is none. */
export function mailer(): { transport: Transporter; from: string } | { error: string } {
	if (!mailFrom) return { error: 'SMTP_EMAIL (or SMTP_FROM) must be set on the server' };
	if (!transport) {
		if (SMTP_URL) transport = nodemailer.createTransport(SMTP_URL);
		else if (SMTP_HOST && SMTP_EMAIL && SMTP_PASSWORD)
			transport = nodemailer.createTransport({
				host: SMTP_HOST,
				port: SMTP_PORT,
				// 465 speaks TLS from the first byte; 587 and 25 upgrade with STARTTLS, which is required.
				secure: SMTP_PORT === 465,
				requireTLS: SMTP_PORT !== 465,
				auth: { user: SMTP_EMAIL, pass: SMTP_PASSWORD },
				pool: true
			});
		else
			return {
				error: 'SMTP_HOST, SMTP_EMAIL and SMTP_PASSWORD (or SMTP_URL) must be set on the server'
			};
	}
	return { transport, from: mailFrom };
}
