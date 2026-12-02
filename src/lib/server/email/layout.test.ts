import { describe, expect, it } from 'vitest';
import { renderEmail } from './layout.ts';

const order = {
	name: 'Abebe',
	order_number: 'KC-1',
	order_url: 'https://kebenacoffee.com/o/1?k=a&b'
};

describe('renderEmail', () => {
	it('turns a link at the end of a sentence into a button after it', () => {
		const { html } = renderEmail(
			{
				key: 'order.placed',
				locale: 'en',
				subject: 'Order {{order_number}}',
				body: '<p>Follow it here: {{order_url}}</p>'
			},
			order
		);
		expect(html).toContain('<p style="margin:0 0 18px">Follow it here:</p>');
		expect(html).toContain('href="https://kebenacoffee.com/o/1?k=a&amp;b"');
		expect(html).toContain('View your order&nbsp;&rarr;');
		expect(html).toContain('<h1');
		expect(html).toContain('Order KC-1</h1>');
	});

	it('splits a paragraph around a link in the middle of it', () => {
		const { html } = renderEmail(
			{
				key: 'order.link',
				locale: 'en',
				subject: null,
				body: '<p>Your order: {{order_url}} Ignore it if not you.</p>'
			},
			order
		);
		expect(html).toMatch(
			/Your order:<\/p><table[\s\S]*View your order[\s\S]*<p[^>]*>Ignore it if not you\.<\/p>/
		);
	});

	it('escapes the values, labels pay links by template, and drops an empty link', () => {
		const { html } = renderEmail(
			{
				key: 'membership.ending',
				locale: 'en',
				subject: 'Hi',
				body: '<p>{{name}}: {{pay_url}}</p><p>{{review_url}}</p>'
			},
			{ name: '<b>Eve</b>', pay_url: 'https://kebenacoffee.com/pay/x' }
		);
		expect(html).toContain('&lt;b&gt;Eve&lt;/b&gt;');
		expect(html).toContain('Renew your membership');
		expect(html).not.toContain('Tell us how you liked it');
	});

	it('lays Arabic out right to left, in Arabic', () => {
		const { html } = renderEmail(
			{ key: 'order.tickets', locale: 'ar', subject: 'x', body: '<p>{{order_url}}</p>' },
			order
		);
		expect(html).toContain('dir="rtl"');
		expect(html).toContain('عرض طلبك&nbsp;&larr;');
	});

	it('carries a plain-text part and the logo inline', () => {
		const email = renderEmail(
			{
				key: 'order.placed',
				locale: 'en',
				subject: 'Order {{order_number}}',
				body: '<p>Thanks, {{name}}! {{order_url}}</p>'
			},
			order
		);
		expect(email.text).toContain('Thanks, Abebe!');
		expect(email.text).toContain('View your order: https://kebenacoffee.com/o/1?k=a&b');
		expect(email.text).not.toMatch(/<[a-z]/);
		expect(email.html).toContain('src="cid:logo@kebenacoffee.com"');
		expect(email.attachments[0].path).toMatch(/^data:image\/png;base64,/);
	});
});
