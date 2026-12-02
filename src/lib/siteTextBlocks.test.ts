import { describe, expect, it } from 'vitest';
import { blocksOf, memberLabel, memberOf } from './siteTextBlocks.ts';

const isPicture = (key: string) => /_photo(_\d+)?$/.test(key);

describe('site text blocks', () => {
	it('keeps a chapter’s picture, title and text together', () => {
		const blocks = blocksOf(
			[
				'history_ch_origins_title',
				'history_ch_origins_body',
				'history_ch_origins_photo',
				'history_ch_jimma_title',
				'history_ch_jimma_photo',
				'history_eyebrow'
			],
			isPicture
		);
		expect(blocks).toEqual([
			{
				id: 'history_ch_origins',
				keys: ['history_ch_origins_title', 'history_ch_origins_body', 'history_ch_origins_photo']
			},
			{ id: 'history_ch_jimma', keys: ['history_ch_jimma_title', 'history_ch_jimma_photo'] },
			{ id: 'area:', keys: ['history_eyebrow'] }
		]);
	});

	it('puts gallery pictures with their farm, and a header picture with the heading', () => {
		const blocks = blocksOf(
			[
				'home_farms_gera_title',
				'home_farms_gera_photo',
				'home_farms_gera_gallery_1_photo',
				'visit_label',
				'visit_title',
				'visit_head_photo',
				'visit_notes_title'
			],
			isPicture
		);
		expect(blocks.map((b) => b.id)).toEqual(['home_farms_gera', 'visit_head', 'area:']);
		expect(blocks[1].keys).toEqual(['visit_label', 'visit_title', 'visit_head_photo']);
		expect(blocks[2].keys).toEqual(['visit_notes_title']);
	});

	it('names each line by its part', () => {
		expect(memberLabel(memberOf('history_ch_origins', 'history_ch_origins_body'))).toBe('Text');
		expect(memberLabel(memberOf('visit_head', 'visit_head_photo'))).toBe(
			'Header picture (optional)'
		);
		expect(memberLabel(memberOf('home_journey_cup', 'home_journey_cup_photo_2'))).toBe('Picture 2');
	});
});
