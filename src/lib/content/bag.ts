import { m } from '#lib/i18n.ts';
import { picture } from './picture.ts';
import { email, phone } from './contact.ts';

/** The Kebena Coffee bag. The notes are read off the printed 250 g bag; the larger sizes are placeholders. */
export type BagSize = {
	id: string;
	/** As printed on the bag. */
	weight: string;
	name: string;
	text: string;
	/** How large this bag stands beside the others, 1 being the largest. */
	scale: number;
};

/** The bag's photo: the coffee bag on the home page, and any product or set without its own. */
export const bagPhoto = () => picture(m.museum_bag_photo, '/hero/bag-front.jpg');

/** The bag's copy, read in the visitor's language; call it while rendering. */
export function bagContent() {
	return {
		eyebrow: m.museum_bag_eyebrow(),
		title: m.museum_bag_title(),
		text: m.museum_bag_text(),
		photo: {
			src: bagPhoto(),
			alt: m.museum_bag_photo_alt(),
			width: 452,
			height: 632
		},
		notes: [
			{ label: m.museum_bag_note_inside_label(), value: m.museum_bag_note_inside_value() },
			{ label: m.museum_bag_note_tasting_label(), value: m.museum_bag_note_tasting_value() },
			{ label: m.museum_bag_note_cup_label(), value: m.museum_bag_note_cup_value() }
		],
		sizes: [
			{
				id: '250',
				weight: m.museum_bag_size_250_weight(),
				name: m.museum_bag_size_250_name(),
				text: m.museum_bag_size_250_text(),
				scale: 0.76
			},
			{
				id: '500',
				weight: m.museum_bag_size_500_weight(),
				name: m.museum_bag_size_500_name(),
				text: m.museum_bag_size_500_text(),
				scale: 0.88
			},
			{
				id: '1000',
				weight: m.museum_bag_size_1000_weight(),
				name: m.museum_bag_size_1000_name(),
				text: m.museum_bag_size_1000_text(),
				scale: 1
			}
		] satisfies BagSize[],
		order: { label: m.museum_bag_order(), all: m.museum_bag_order_all() },
		visit: { label: m.museum_bag_visit(), href: '#visit' },
		contact: { email: email(), phone: phone() }
	};
}
