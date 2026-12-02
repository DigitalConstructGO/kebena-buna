/**
 * The museum's phone, email and map link, wherever the site, its emails and its assistant give
 * them. Changed from Website › Site text (`contact_phone_tel`, `contact_email_mail`,
 * `contact_directions_url`); read when called, so a change shows on the next page.
 */
import { m } from '#lib/i18n.ts';
import { mail, tel, telHref, url } from './values.ts';

export const phone = () => tel(m.contact_phone_tel, '+251 912 605 824');
export const email = () => mail(m.contact_email_mail, 'info@kebenageneraltrading.com');
export const directionsUrl = () =>
	url(
		m.contact_directions_url,
		'https://www.google.com/maps/search/?api=1&query=Coffee+cup+building+Jimma+Ethiopia'
	);
/** The `tel:` link for the museum's phone. */
export const phoneHref = () => telHref(phone());
