/**
 * The frame every email goes out in: the logo on cream under the logo's red band, the subject as
 * the headline, the template's own words, and the museum's address under it all. Staff write only
 * the middle (Admin › Templates); this gives every one of them the same look.
 *
 * A link placeholder (`{{order_url}}`, `{{pay_url}}`…) becomes a button where it stands: the
 * paragraph is split around it, so "Renew in one tap: {{pay_url}}" reads as the sentence and then
 * the button. Its label comes from the placeholder's name, in the template's language.
 *
 * Email clients ignore most of CSS, so this is tables and inline styles. The logo travels inside
 * the message (`cid:`) rather than from the site, so it shows before images are allowed.
 */
import logo from './logo.png?inline';
import { m } from '#lib/i18n.ts';
import { getTextDirection, locales, type Locale } from '#lib/paraglide/runtime.js';
import { email, phone, phoneHref } from '#lib/content/contact.ts';
import { SITE_URL } from '#lib/site/seo.ts';
import { escapeHtml, renderTemplate, type Payload } from '#lib/server/notify.ts';

/** The logo's colours (cream, coffee, the red band, the leaves) and the site's forest green. */
const C = {
	page: '#efe4cf',
	header: '#f7ead0',
	band: '#9a1d12',
	card: '#fffbf3',
	rule: '#ead8b4',
	gold: '#c79a2e',
	heading: '#2a1609',
	text: '#3b3227',
	muted: '#7a6a55',
	link: '#8a3c0f',
	button: '#6b2a0c',
	buttonText: '#fff7e8',
	footer: '#233021',
	footerTitle: '#e7c065',
	footerText: '#e6dcc3',
	footerLink: '#f2d48a',
	note: '#857257'
};

const SANS =
	"'Helvetica Neue',Helvetica,Arial,'Noto Sans Ethiopic',Nyala,'Noto Naskh Arabic',Tahoma,sans-serif";
const SERIF = "Georgia,'Times New Roman','Noto Serif Ethiopic',Nyala,'Noto Naskh Arabic',serif";

const LOGO_CID = 'logo@kebenacoffee.com';

export type EmailTemplate = { key: string; locale: string; subject: string | null; body: string };

export type RenderedEmail = {
	subject: string;
	html: string;
	text: string;
	attachments: { filename: string; path: string; cid: string; contentDisposition: 'inline' }[];
};

/** A link placeholder: any `{{…_url}}`. */
const URL_FIELD = /\{\{\s*([a-z0-9_]+_url)\s*\}\}/gi;
/** Where a link placeholder stood in the rendered body, until it becomes a button. */
const MARK = /\uE000([a-z0-9_]+)\uE000/gi;

/** What the button says, from the placeholder's name. */
function label(field: string, key: string, locale: Locale): string {
	const o = { locale };
	switch (field) {
		case 'order_url':
			return m.email_action_order({}, o);
		case 'pay_url':
			return key.startsWith('membership.')
				? m.email_action_renew({}, o)
				: m.email_action_pay({}, o);
		case 'review_url':
			return m.email_action_review({}, o);
		case 'tracking_url':
			return m.email_action_track({}, o);
		case 'certificate_url':
			return m.email_action_certificate({}, o);
		default:
			return m.email_action_open({}, o);
	}
}

function button(href: string, text: string, rtl: boolean): string {
	const arrow = rtl ? '&larr;' : '&rarr;';
	return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="${rtl ? 'right' : 'left'}" style="margin:6px 0 26px;border-collapse:separate"><tr><td bgcolor="${C.button}" style="border-radius:999px;background:${C.button}"><a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:${SANS};font-size:15px;font-weight:600;line-height:1.2;color:${C.buttonText};text-decoration:none;border-radius:999px">${escapeHtml(text)}&nbsp;${arrow}</a></td></tr></table><div style="clear:both;line-height:0;font-size:0">&nbsp;</div>`;
}

const inlineLink = (href: string, text: string) =>
	`<a href="${escapeHtml(href)}" target="_blank" style="color:${C.link};text-decoration:underline">${text}</a>`;

/** Bare addresses in the text (not inside a tag, not already a link) become links. */
function linkify(html: string): string {
	let inLink = 0;
	return html
		.split(/(<[^>]+>)/)
		.map((part) => {
			if (part.startsWith('<')) {
				if (/^<a\b/i.test(part)) inLink++;
				else if (/^<\/a>/i.test(part)) inLink = Math.max(0, inLink - 1);
				return part;
			}
			if (inLink) return part;
			return part.replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (url) => inlineLink(url, url));
		})
		.join('');
}

/** Inline styles on the tags a template uses, unless the template styled them itself. */
function styleTags(html: string): string {
	const css: Record<string, string> = {
		p: 'margin:0 0 18px',
		a: `color:${C.link};text-decoration:underline`,
		ul: 'margin:0 0 18px;padding-inline-start:22px',
		ol: 'margin:0 0 18px;padding-inline-start:22px',
		li: 'margin:0 0 6px',
		strong: `color:${C.heading}`,
		b: `color:${C.heading}`,
		h2: `margin:8px 0 12px;font-family:${SERIF};font-size:19px;font-weight:600;color:${C.heading}`,
		h3: `margin:8px 0 10px;font-size:16px;font-weight:600;color:${C.heading}`
	};
	return html.replace(
		/<(p|a|ul|ol|li|strong|b|h2|h3)\b([^>]*)>/gi,
		(whole, tag: string, attrs: string) =>
			/\bstyle\s*=/i.test(attrs) ? whole : `<${tag}${attrs} style="${css[tag.toLowerCase()]}">`
	);
}

/** The body as plain text, for the text part every email also carries. */
function toText(html: string): string {
	return html
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/(p|div|h[1-6]|li|tr|table)>/gi, '\n\n')
		.replace(/<li\b[^>]*>/gi, '• ')
		.replace(/<[^>]+>/g, '')
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/** Renders a template with its values into a finished email: subject, HTML, text and the logo. */
export function renderEmail(template: EmailTemplate, payload: Payload): RenderedEmail {
	const locale = (locales as readonly string[]).includes(template.locale)
		? (template.locale as Locale)
		: 'en';
	const o = { locale };
	const rtl = getTextDirection(locale) === 'rtl';
	const start = rtl ? 'right' : 'left';

	const subject = renderTemplate(template.subject ?? '', payload).trim() || 'Kebena Coffee';

	// Links first, so the address is never escaped into the text and can become a button.
	const links: { field: string; url: string }[] = [];
	const marked = template.body.replace(URL_FIELD, (_, field: string) => {
		const url = String(payload[field] ?? '').trim();
		if (!/^https?:\/\//i.test(url)) return url ? escapeHtml(url) : '';
		links.push({ field, url });
		return `\uE000${field}\uE000`;
	});
	const urlOf = (field: string) => links.find((l) => l.field === field)?.url ?? '';

	let body = styleTags(linkify(renderTemplate(marked, payload, true)));
	// A link inside a paragraph splits it: the words before, the button, the words after.
	body = body.replace(/<p\b([^>]*)>([\s\S]*?)<\/p>/gi, (whole, attrs: string, inner: string) => {
		if (!MARK.test(inner)) return whole;
		MARK.lastIndex = 0;
		return inner
			.split(MARK)
			.map((part, i) =>
				i % 2
					? button(urlOf(part), label(part, template.key, locale), rtl)
					: part.trim()
						? `<p${attrs}>${part.trim()}</p>`
						: ''
			)
			.join('');
	});
	// Anywhere else (a list item, a div), it stays in the line as a link.
	body = body.replace(MARK, (_, field: string) =>
		inlineLink(urlOf(field), escapeHtml(label(field, template.key, locale)))
	);

	const text = [
		subject,
		toText(
			renderTemplate(
				template.body.replace(URL_FIELD, (_, field: string) => {
					const url = String(payload[field] ?? '').trim();
					return url ? `\n\n${label(field, template.key, locale)}: ${url}\n\n` : '';
				}),
				payload
			)
		),
		'—',
		m.contact_address_value({}, o),
		[phone(), email(), SITE_URL].join(' · ')
	].join('\n\n');

	const staff = template.key.startsWith('staff.');
	const note = staff ? m.email_footer_staff({}, o) : m.email_footer_customer({}, o);
	const preheader = toText(renderTemplate(template.body.replace(URL_FIELD, ''), payload))
		.replace(/\s+/g, ' ')
		.slice(0, 140);
	const first = links[0]?.url;
	const site = new URL(SITE_URL);
	const year = new Date().getFullYear();
	const e = escapeHtml;

	const html = `<!doctype html>
<html lang="${locale}" dir="${rtl ? 'rtl' : 'ltr'}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${e(subject)}</title>
<style>
	body { margin: 0; padding: 0; }
	a[x-apple-data-detectors] { color: inherit !important; text-decoration: none !important; }
	@media (max-width: 620px) {
		.kc-outer { padding: 12px 6px !important; }
		.kc-pad { padding-left: 24px !important; padding-right: 24px !important; }
		.kc-h1 { font-size: 22px !important; }
	}
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.page};font-size:1px;line-height:1px">${e(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${C.page}" style="background:${C.page}">
<tr><td class="kc-outer" align="center" style="padding:32px 12px">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px">

<tr><td align="center" bgcolor="${C.header}" style="background:${C.header};border-top:6px solid ${C.band};border-radius:18px 18px 0 0;padding:30px 24px 24px;border-bottom:1px solid ${C.rule}">
<a href="${e(site.origin)}" target="_blank" style="text-decoration:none"><img src="cid:${LOGO_CID}" width="112" alt="Kebena Coffee Museum" style="display:block;width:112px;max-width:112px;height:auto;border:0;outline:none;font-family:${SERIF};font-size:20px;color:${C.heading}"></a>
</td></tr>

<tr><td class="kc-pad" bgcolor="${C.card}" dir="${rtl ? 'rtl' : 'ltr'}" style="background:${C.card};padding:40px 48px 30px;text-align:${start};font-family:${SANS};font-size:16px;line-height:1.65;color:${C.text}">
<h1 class="kc-h1" style="margin:0 0 14px;font-family:${SERIF};font-size:26px;line-height:1.25;font-weight:600;color:${C.heading}">${e(subject)}</h1>
<table role="presentation" cellspacing="0" cellpadding="0" border="0" align="${start}" style="margin:0 0 26px"><tr><td width="56" height="3" bgcolor="${C.gold}" style="width:56px;height:3px;background:${C.gold};font-size:0;line-height:0">&nbsp;</td></tr></table>
<div style="clear:both;line-height:0;font-size:0">&nbsp;</div>
${body}
${first ? `<p style="margin:8px 0 0;padding-top:18px;border-top:1px solid ${C.rule};font-size:12px;line-height:1.6;color:${C.muted}">${e(m.email_link_fallback({}, o))}<br><a href="${e(first)}" target="_blank" style="color:${C.link};word-break:break-all">${e(first)}</a></p>` : ''}
</td></tr>

<tr><td class="kc-pad" bgcolor="${C.footer}" dir="${rtl ? 'rtl' : 'ltr'}" style="background:${C.footer};border-radius:0 0 18px 18px;padding:28px 48px 30px;text-align:${start};font-family:${SANS};font-size:13px;line-height:1.7;color:${C.footerText}">
<p style="margin:0 0 6px;font-family:${SERIF};font-size:17px;font-weight:600;color:${C.footerTitle}">${e(m.home_footer_brand({}, o))}</p>
<p style="margin:0 0 12px">${e(m.contact_address_value({}, o))}<br>${e(m.contact_hours_value({}, o))}</p>
<p style="margin:0"><a href="${e(phoneHref())}" style="color:${C.footerLink};text-decoration:none;white-space:nowrap" dir="ltr">${e(phone())}</a>&nbsp; · &nbsp;<a href="mailto:${e(email())}" style="color:${C.footerLink};text-decoration:none;white-space:nowrap">${e(email())}</a>&nbsp; · &nbsp;<a href="${e(site.origin)}" target="_blank" style="color:${C.footerLink};text-decoration:none;white-space:nowrap">${e(site.host)}</a></p>
</td></tr>

<tr><td align="center" style="padding:22px 28px 8px;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.note}">
${e(note)}<br>&copy; ${year} ${e(m.home_footer_legal_name({}, o))}
</td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;

	return {
		subject,
		html,
		text,
		attachments: [
			{ filename: 'kebena.png', path: logo, cid: LOGO_CID, contentDisposition: 'inline' }
		]
	};
}
