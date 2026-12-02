import { describe, expect, it } from 'vitest';
import { VALID, isoDate, monthList, num, span, url, valueKind } from './values.ts';

const said = (v: string) => () => v;

describe('values staff set in Site text', () => {
	it('reads numbers, ranges and months, and falls back on anything else', () => {
		expect(num(said('2,000'), 1)).toBe(2000);
		expect(num(said('11.5'), 1)).toBe(11.5);
		expect(num(said('many'), 7)).toBe(7);
		expect(span(said('1400–2100'), [0, 0])).toEqual([1400, 2100]);
		expect(span(said('2100-1400'), [0, 0])).toEqual([0, 0]);
		expect(monthList(said('10, 11, 12, 1'), [])).toEqual([10, 11, 12, 1]);
		expect(monthList(said('13'), [9])).toEqual([9]);
	});

	it('takes only safe links and real dates', () => {
		expect(url(said('#archive'), '#')).toBe('#archive');
		expect(url(said('//elsewhere.example'), '#')).toBe('#');
		expect(url(said('javascript:alert(1)'), '#')).toBe('#');
		expect(isoDate(said('2026-02-30'), '2026-01-01')).toBe('2026-01-01');
		expect(VALID.picture('/media/a.webp')).toBe(true);
		expect(VALID.picture('http://plain.example/a.webp')).toBe(false);
	});

	it('knows a value from its name, and a picture from its address', () => {
		expect(valueKind('contact_phone_tel', '+251 912 605 824')).toBe('phone');
		expect(valueKind('home_journey_cup_photo', '/journey/cup.webp')).toBe('picture');
		expect(valueKind('home_journey_cup_photo_2', '')).toBe('picture');
		expect(valueKind('contact_head_photo', '')).toBe('picture');
		expect(valueKind('home_journey_prev_photo', 'Previous photo')).toBeNull();
		expect(valueKind('visit_title', 'Plan your visit')).toBeNull();
	});
});
