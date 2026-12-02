import { tourScenes } from '#lib/server/tour.ts';
import type { PageServerLoad } from './$types';

/** The 360° tour, opened on the scene named in `?scene=` or else the first starting scene. */
export const load: PageServerLoad = async ({ url }) => {
	const scenes = await tourScenes();
	const asked = url.searchParams.get('scene');
	const start = scenes.find((s) => s.slug === asked) ?? scenes.find((s) => s.isStart) ?? scenes[0];
	return { scenes, start: start?.slug ?? null };
};
