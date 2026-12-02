import { shopHasProducts } from '#lib/server/cart.ts';

/** "The museum, in a bag" sends visitors to the shop: it shows only while the shop has coffee. */
export const load = async () => ({ shopOpen: await shopHasProducts() });
