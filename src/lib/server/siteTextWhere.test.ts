import { describe, expect, it } from 'vitest';
import { MESSAGE_KEYS } from './siteText.ts';
import { scanSiteText } from '../../../scripts/siteTextWhere.ts';

describe('where the site text shows', () => {
	const where = scanSiteText(process.cwd(), MESSAGE_KEYS);
	const uses = (key: string) => where.keys[key].map((u) => `${u.page} › ${u.area}`);

	it('puts the menu on every page', () => {
		expect(uses('site_nav_shop')).toContain('* › Menu');
	});

	it('keeps a home page section on the home page, though the footer shares its file', () => {
		expect(uses('home_farms_title')).toEqual(['/(museum) › Farms']);
		expect(uses('home_footer_brand')).toContain('* › Footer');
	});

	it('finds keys looked up by name', () => {
		expect(uses('history_ch_jimma_title')).toEqual(['/(museum)/history › Chapters']);
		expect(uses('kingdoms_gera_name')).toEqual(['/(museum)/kingdoms › Gera']);
	});

	it('names a page heading and a page address', () => {
		expect(uses('visit_title')).toEqual(['/(site)/visit › Page heading']);
		expect(where.pages.find((p) => p.id === '/(site)/visit')?.path).toBe('/visit');
	});
});
