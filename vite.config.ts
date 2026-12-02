import { paraglideVitePlugin } from '@inlang/paraglide-js';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { adminKit } from '@nahu/admin-kit/vite';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { siteTextWhere } from './scripts/siteTextWhere.ts';

/**
 * Each compiled message asks `#lib/siteTextEdits.ts` for the dashboard's edit before giving its
 * own text. Done here, message by message, so a page's bundle keeps only the messages it uses.
 */
function siteTextEdits(): Plugin {
	const edits = fileURLToPath(new URL('./src/lib/siteTextEdits.ts', import.meta.url));
	const message = /virtual:paraglide\/[^/]+\/messages\/([A-Za-z_$][\w$]*)\.js$/;
	return {
		name: 'kebena:site-text-edits',
		enforce: 'post',
		transform(code, id) {
			const key = message.exec(id)?.[1];
			if (!key || key.startsWith('_')) return;
			const head = `export const ${key} =`;
			if (code.split(head).length !== 2) this.error(`site text: no single "${head}" in ${id}`);
			return (
				`import { edited as __edited, said as __said } from ${JSON.stringify(edits)};\n` +
				code.replace(head, `const __written_${key} =`) +
				`\nexport const ${key} = (inputs = {}, options = {}) => __said(${JSON.stringify(key)},` +
				` __edited(${JSON.stringify(key)}, inputs, options.locale ?? getLocale()) ??` +
				` __written_${key}(inputs, options));\n`
			);
		}
	};
}

export default defineConfig({
	// gsap's plugin entry points don't load as plain Node ESM; bundle it into the server build
	ssr: { noExternal: ['gsap'] },
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter(),
			// the page's CSS comes in the HTML: as separate files it waited for the line behind the
			// scripts, fonts and the hero's picture, and nothing could be drawn until it arrived
			inlineStyleThreshold: 200_000
		}),

		paraglideVitePlugin({
			project: './project.inlang',
			outdir: './src/lib/paraglide',
			emitTsDeclarations: true,
			// The public site keeps its language in the URL (/am/history), so each language's pages
			// can be prerendered. Staff pages have no prefix and keep the language their user chose.
			strategy: ['url', 'cookie', 'baseLocale'],
			routeStrategies: [
				{ match: '/dashboard/:path(.*)?', strategy: ['cookie', 'baseLocale'] },
				{ match: '/kc-login', strategy: ['cookie', 'baseLocale'] },
				{ match: '/logout', strategy: ['cookie', 'baseLocale'] },
				{ match: '/api/:path(.*)?', exclude: true },
				{ match: '/health/:path(.*)?', exclude: true },
				{ match: '/media/:path(.*)?', exclude: true }
			]
		}),
		siteTextEdits(),
		siteTextWhere(),
		adminKit()
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'client',
					browser: {
						enabled: true,
						provider: playwright(),
						instances: [{ browser: 'chromium', headless: true }]
					},
					include: ['src/**/*.svelte.{test,spec}.{js,ts}'],
					exclude: ['src/lib/server/**']
				}
			},

			{
				extends: './vite.config.ts',
				test: {
					name: 'server',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}'],
					exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
				}
			}
		]
	}
});
