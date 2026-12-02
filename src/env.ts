import { defineEnvVars } from '@sveltejs/kit/env';

/** An optional variable: unset or blank reads as `undefined`. */
const optional = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'The database connection string.' },
	ORIGIN: {
		description: 'The app origin (base URL), e.g. `http://localhost:5173`.'
	},
	BETTER_AUTH_SECRET: {
		description:
			'Secret used to sign tokens. For production use 32 characters generated with high entropy. See [Better Auth installation](https://www.better-auth.com/docs/installation).'
	},
	SMS_KEY: {
		schema: optional,
		description: 'GeezSMS API key. Unset: text messages fail with a reason and wait for a retry.'
	},
	SMTP_HOST: {
		schema: optional,
		description:
			'Mail server, e.g. `mail.kebenacoffee.com`. With `SMTP_EMAIL` and `SMTP_PASSWORD`; or set `SMTP_URL` instead. Neither: emails fail with a reason.'
	},
	SMTP_PORT: {
		schema: (value) => (value?.trim() ? Number(value) : 465),
		description: '`465` (SSL, the default) or `587` (STARTTLS).'
	},
	SMTP_EMAIL: {
		schema: optional,
		description: 'The mailbox that signs in to `SMTP_HOST`, and the From address by default.'
	},
	SMTP_PASSWORD: {
		schema: optional,
		description: "That mailbox's password."
	},
	SMTP_URL: {
		schema: optional,
		description:
			'The whole mail server in one, e.g. `smtps://user:pass@mail.example.com:465`, in place of the `SMTP_HOST` set.'
	},
	SMTP_FROM: {
		schema: optional,
		description:
			'The From of every email, e.g. `Kebena Coffee <hello@kebenacoffee.com>`. Unset: `Kebena Coffee <SMTP_EMAIL>`.'
	},
	NOTIFY_DRY_RUN: {
		schema: (value) => (value === 'true' ? true : value === 'false' ? false : undefined),
		description:
			'`true`: messages are rendered and marked sent without reaching any provider. Unset: on in the dev server (the seed holds made-up numbers), off otherwise.'
	},
	TICKET_QR_SECRET: {
		schema: optional,
		description:
			'Seed of the key that signs ticket QR codes (any long random string). Changing it voids every QR already issued. Unset: derived from `BETTER_AUTH_SECRET`.'
	},
	CHAPA_SECRET_KEY: {
		schema: optional,
		description:
			'Chapa secret key. Unset: web orders wait for staff to take payment, and no "Pay now" button is shown.'
	},
	CHAPA_WEBHOOK_SECRET: {
		schema: optional,
		description:
			'Signs Chapa webhooks to `/api/payments/chapa`. Unset: webhooks are accepted, then verified with Chapa anyway.'
	},
	FILES_DIR: {
		schema: optional,
		description:
			"Where uploads are written and served from (the kit's `files.ts`). Unset: `.tempFiles` in the working directory. Declared here, or `$env/dynamic/private` never hands it to the kit."
	},
	GEMINI_API_KEY: {
		schema: optional,
		description:
			'Google Gemini API key for the site assistant (`/api/chat`). Get one at https://aistudio.google.com/apikey. Unset: the chat button is hidden and `/api/chat` answers 503.'
	},
	GEMINI_MODEL: {
		description:
			'The Gemini models the site assistant uses, comma-separated: the first, then the next whenever one is out of quota or overloaded.',
		schema: (value) =>
			(value || 'gemini-3.8-flash,gemini-3.7-flash,gemini-3.5-flash,gemini-flash-latest')
				.split(',')
				.map((m) => m.trim())
				.filter(Boolean)
	},
	JOBS_ENABLED: {
		schema: (value) => value !== 'false',
		description:
			'`false`: this server runs no background jobs (the sender, hold release). On by default.'
	}
});
