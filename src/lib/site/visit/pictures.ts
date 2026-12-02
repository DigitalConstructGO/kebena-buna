import { publicFileUrl } from '@nahu/admin-kit/files';
import { m } from '#lib/i18n.ts';
import { picture } from '#lib/content/picture.ts';

/**
 * A photo from the design's own set, for a bookable, event or quiz with none uploaded yet. Each can
 * be swapped from Website › Site text.
 */
const FALLBACK: Record<string, () => string> = {
	guided_tour: () => picture(m.visit_default_tour_photo, '/tour/hall.webp'),
	ceremony: () => picture(m.visit_default_ceremony_photo, '/journey/jebena.webp'),
	cupping: () => picture(m.visit_default_cupping_photo, '/journey/cup.webp'),
	group_visit: () => picture(m.visit_default_group_photo, '/journey/roasting.webp'),
	event: () => picture(m.events_default_photo, '/tour/atrium.webp'),
	quiz: () => picture(m.quiz_default_photo, '/tour/collection.webp')
};

/** The picture to show: the uploaded one (served from `/media`), else the kind's stand-in. */
export const pictureOf = (image: string | null | undefined, kind: string) =>
	image
		? publicFileUrl(image)
		: (FALLBACK[kind]?.() ?? picture(m.visit_default_photo, '/tour/collection.webp'));
