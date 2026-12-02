/**
 * The coffee quiz as a visitor takes it: nothing to fill in to start; a pass asks for a name and an
 * email and earns the certificate, its reward and a page anyone can check by number; a fail shows
 * only the score and asks for nothing; the right answers never reach the page before they are sent.
 *
 * Needs the seed's quiz `coffee-basics` (`scripts/seed/quiz.ts`), with unlimited attempts. Each run
 * uses a new email address, so a once-per-person certificate is earned every time.
 */
import { expect, test, type Page } from '@playwright/test';

const email = () => `quiz-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

/** The seeded quiz's right answers, by a word of each question. */
const RIGHT: [RegExp, string[]][] = [
	[/first grown wild/, ['The Kaffa forests of Ethiopia']],
	[/Kaldi/, ['True']],
	[/clay coffee pot/, ['Jebena']],
	[/coffee-growing regions/, ['Yirgacheffe', 'Sidama', 'Harar']],
	[/first round/, ['Abol']],
	[/“buna”/, ['Coffee']],
	[/processing coffee cherries/, ['Washed', 'Natural (sun-dried)', 'Honey']],
	[/caffeine/, ['False']],
	[/Kebena coffee museum/, ['Jimma']]
];

async function start(page: Page, slug = 'coffee-basics') {
	await page.goto(`/quiz/${slug}`);
	await page.waitForLoadState('networkidle');
	await expect(page.getByRole('textbox')).toHaveCount(0);
	await page.getByRole('button', { name: 'Start the quiz' }).click();
	await expect(page.getByRole('button', { name: 'Send my answers' })).toBeVisible();
}

/** Ticks every right answer of the seeded quiz and sends them. */
async function passSeeded(page: Page) {
	const questions = page.locator('fieldset.question');
	await expect(questions).toHaveCount(RIGHT.length);
	for (const question of await questions.all()) {
		const prompt = (await question.locator('legend .prompt').textContent()) ?? '';
		const right = RIGHT.find(([words]) => words.test(prompt));
		expect(right, prompt).toBeTruthy();
		for (const answer of right![1])
			await question.locator('label.opt').filter({ hasText: answer }).first().click();
	}
	await page.getByRole('button', { name: 'Send my answers' }).click();
	await expect(page.getByText('Well done! You passed.')).toBeVisible();
}

/** After a pass: the name and email the certificate goes to. */
async function claim(page: Page, name: string, address: string) {
	await page.waitForLoadState('networkidle');
	await page.getByRole('textbox', { name: 'Your name' }).fill(name);
	await page.getByRole('textbox', { name: 'Email' }).fill(address);
	await page.getByRole('button', { name: 'Send my certificate' }).click();
}

test('a pass earns a certificate, a reward and a number anyone can check', async ({ page }) => {
	await start(page);

	// The answers are on the server only until the attempt is sent.
	expect(await page.content()).not.toMatch(/isCorrect":true|explanation":\{/);

	await passSeeded(page);
	await expect(page.getByRole('heading', { name: 'Get your certificate' })).toBeVisible();
	await expect(page.locator('.reward')).toHaveCount(0);
	await claim(page, 'E2E Quiz Winner', email());

	await expect(page.getByText('Well done, E2E Quiz Winner! You passed.')).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Get your certificate' })).toHaveCount(0);
	await expect(page.locator('.score')).toHaveText('100%');
	await expect(page.getByText(/A free macchiato/)).toBeVisible();
	await expect(page.locator('.reward .code')).toHaveText(/^QZ-[A-Z0-9]{8}$/);
	await expect(page.getByRole('heading', { name: 'The answers' })).toBeVisible();

	await page.getByRole('link', { name: 'See your certificate' }).click();
	await expect(
		page.getByRole('heading', { name: 'Certificate of Coffee Knowledge' })
	).toBeVisible();
	await expect(page.locator('.certificate .name')).toHaveText('E2E Quiz Winner');
	await expect(page.locator('.certificate .qr svg')).toBeVisible();
	const number = (await page.locator('.certificate dd.num').textContent())?.trim() ?? '';
	expect(number).toMatch(/^KQ-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

	await page.goto('/certificates/verify');
	await page.waitForLoadState('networkidle');
	await page.getByRole('textbox', { name: 'Certificate number' }).fill(number.toLowerCase());
	await page.getByRole('button', { name: 'Check' }).click();
	await expect(page.getByText(`A genuine certificate, number ${number}.`)).toBeVisible();
	await expect(page.getByText('E2E Quiz Winner')).toBeVisible();
});

test('a second pass with the same email earns nothing more', async ({ page }) => {
	const address = email();
	await start(page);
	await passSeeded(page);
	await claim(page, 'E2E Twice', address);
	await expect(page.locator('.reward .code')).toBeVisible();

	await start(page);
	await passSeeded(page);
	await claim(page, 'E2E Twice', address.toUpperCase());
	await expect(page.getByText(/already has a certificate for this quiz/)).toBeVisible();
	await expect(page.locator('.reward')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'See your certificate' })).toHaveCount(0);
});

test('a fail shows the score only, asks for nothing, and offers another try', async ({ page }) => {
	await start(page);
	await page.getByRole('button', { name: 'Send my answers' }).click();

	await expect(page.getByText('Not this time: the pass mark is 70%.')).toBeVisible();
	await expect(page.getByRole('textbox')).toHaveCount(0);
	await expect(page.locator('.score')).toHaveText('0%');
	await expect(page.getByRole('heading', { name: 'The answers' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'See your certificate' })).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Try again' })).toBeVisible();
});

test('an unknown certificate number is refused', async ({ page }) => {
	await page.goto('/certificates/verify');
	await page.waitForLoadState('networkidle');
	await page.getByRole('textbox', { name: 'Certificate number' }).fill('KQ-0000-0000');
	await page.getByRole('button', { name: 'Check' }).click();
	await expect(page.getByText(/We have no certificate numbered KQ-0000-0000/)).toBeVisible();
});

test('staff build a one-try quiz with a café code, and revoke a certificate', async ({
	page,
	browser
}) => {
	const staffEmail = process.env.E2E_STAFF_EMAIL;
	const password = process.env.E2E_STAFF_PASSWORD;
	test.skip(
		!staffEmail || !password,
		'Set E2E_STAFF_EMAIL and E2E_STAFF_PASSWORD to run the staff steps.'
	);
	const n = Date.now();
	const slug = `e2e-quiz-${n}`;

	// Staff, in their own session: a quiz of one question, one attempt each, a café code.
	const staff = await (await browser.newContext()).newPage();
	await staff.goto('/kc-login');
	await staff.waitForLoadState('networkidle');
	await staff.locator('input[name=email]').fill(staffEmail!);
	await staff.locator('input[name=password]').fill(password!);
	await staff.getByRole('button', { name: 'Sign in' }).click();
	await staff.waitForURL(/\/dashboard/);

	await staff.goto('/dashboard/content/quizzes');
	await staff.waitForLoadState('networkidle');
	await staff.getByRole('button', { name: 'New quiz' }).click();
	const quizDialog = staff.getByRole('dialog');
	await quizDialog.getByLabel('Title (English)').fill(`E2E quiz ${n}`);
	await quizDialog.getByLabel('Address').fill(slug);
	await quizDialog.getByText('Unlimited attempts').click();
	await quizDialog.getByLabel('Attempts per person').fill('1');
	await quizDialog.getByLabel('Café code').fill('CAFE-E2E');
	await quizDialog.getByRole('button', { name: 'Save changes' }).click();
	await expect(quizDialog).toHaveCount(0);

	await staff.getByRole('link', { name: `E2E quiz ${n}` }).click();
	await staff.getByRole('button', { name: 'Add question' }).click();
	const questionDialog = staff.getByRole('dialog');
	await questionDialog.getByLabel('Question (English)').fill('Which word means coffee?');
	await questionDialog.getByLabel('Answer A (English)').fill('Buna');
	await questionDialog.getByLabel('Answer B (English)').fill('Shai');
	await questionDialog.getByText('A. Buna').click();
	await questionDialog.getByRole('button', { name: 'Save changes' }).click();
	await expect(questionDialog).toHaveCount(0);
	await expect(staff.getByText('Which word means coffee?').first()).toBeVisible();
	const quizId = new URL(staff.url()).pathname.split('/').pop();

	// A winner gets the café code.
	await start(page, slug);
	await page.locator('label.opt').filter({ hasText: 'Buna' }).click();
	await page.getByRole('button', { name: 'Send my answers' }).click();
	await expect(page.getByText(/You passed/)).toBeVisible();
	await claim(page, 'E2E Café Winner', email());
	await expect(page.locator('.reward .code')).toHaveText('CAFE-E2E');
	await page.getByRole('link', { name: 'See your certificate' }).click();
	const certificate = page.url();

	// One try per browser: a fail is final, and starting again is refused.
	const other = await (await browser.newContext()).newPage();
	await start(other, slug);
	await other.getByRole('button', { name: 'Send my answers' }).click();
	await expect(other.getByText('You have used all your attempts at this quiz.')).toBeVisible();
	await expect(other.getByRole('link', { name: 'Try again' })).toHaveCount(0);
	await other.goto(`/quiz/${slug}`);
	await other.waitForLoadState('networkidle');
	await other.getByRole('button', { name: 'Start the quiz' }).click();
	await expect(other.getByText('You have used all your attempts at this quiz (1).')).toBeVisible();

	// Staff revoke the winner's certificate; its page says so.
	await staff.goto(`/dashboard/content/quizzes/certificates?quiz=${quizId}`);
	await staff.waitForLoadState('networkidle');
	await staff.getByRole('button', { name: 'Revoke' }).first().click();
	await staff.getByRole('dialog').getByLabel('Reason').fill('E2E test');
	await staff.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click();
	await expect(staff.getByText('Revoked')).toBeVisible();
	await page.goto(certificate);
	await expect(page.getByText(/has been withdrawn/)).toBeVisible();

	// Tidy up: the quiz leaves the site.
	await staff.goto(`/dashboard/content/quizzes/${quizId}`);
	await staff.waitForLoadState('networkidle');
	await staff.getByRole('button', { name: 'Delete' }).click();
	await staff.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
	await staff.waitForURL(/\/dashboard\/content\/quizzes$/);
});
