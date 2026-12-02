import { describe, expect, it } from 'vitest';
import { parseRecord, recordAt, recordAttr, recordOfPage } from './siteRecords.ts';

describe('site records', () => {
	it('knows the thing a public address is the page of', () => {
		expect(recordAt('/events/coffee-night')).toEqual({ kind: 'event', slug: 'coffee-night' });
		expect(recordAt('/am/shop/house-blend')).toEqual({ kind: 'product', slug: 'house-blend' });
		expect(recordAt('/shop/bundle/gift-set')).toEqual({ kind: 'bundle', slug: 'gift-set' });
		expect(recordAt('/quiz/beans/abc123')).toEqual({ kind: 'quiz', slug: 'beans' });
		expect(recordAt('/shop/bundle')).toBeNull();
		expect(recordAt('/events')).toBeNull();
		expect(recordAt('/visit')).toBeNull();
	});

	it('names a page made in Website › Pages by its own slug', () => {
		expect(recordOfPage('/(site)/[...path]', '/fr/visit/coffee-ceremony')).toEqual({
			kind: 'page',
			slug: 'coffee-ceremony'
		});
		expect(recordOfPage('/(site)/contact', '/contact')).toBeNull();
	});

	it('reads back what it marks a picture with, and nothing else', () => {
		expect(parseRecord(recordAttr('scene', 'hall'))).toEqual({ kind: 'scene', slug: 'hall' });
		expect(parseRecord('user:1')).toBeNull();
		expect(parseRecord('scene:')).toBeNull();
		expect(parseRecord(null)).toBeNull();
	});
});
