/**
 * Three quiz levels and a first quiz to start from, written in English (the other languages fall
 * back to it until staff translate). Adds nothing when a quiz is already there, so it is safe to
 * run again: `tsx --env-file=.env scripts/seed/one.ts quiz`.
 */
import { db, schema as s } from './db.ts';

const LEVELS = [
	{
		name: {
			en: 'Beginner',
			am: 'ጀማሪ',
			om: 'Jalqabaa',
			ar: 'مبتدئ',
			it: 'Principiante',
			fr: 'Débutant'
		},
		description: { en: 'For anyone who has ever enjoyed a cup.' }
	},
	{
		name: {
			en: 'Enthusiast',
			am: 'ወዳጅ',
			om: 'Jaalataa',
			ar: 'هاوٍ',
			it: 'Appassionato',
			fr: 'Passionné'
		},
		description: { en: 'You know your Yirgacheffe from your Harar.' }
	},
	{
		name: { en: 'Expert', am: 'ባለሙያ', om: 'Ogeessa', ar: 'خبير', it: 'Esperto', fr: 'Expert' },
		description: { en: 'Growers, roasters and baristas.' }
	}
];

type Question = {
	type: 'single' | 'multiple' | 'true_false';
	prompt: string;
	explanation?: string;
	points?: number;
	partialCredit?: boolean;
	/** Answers, the right ones starting with `*`; none for true or false. */
	answers?: string[];
	/** True or false only. */
	truth?: boolean;
};

const QUESTIONS: Question[] = [
	{
		type: 'single',
		prompt: 'Where is coffee believed to have first grown wild?',
		answers: ['*The Kaffa forests of Ethiopia', 'Yemen', 'Brazil', 'Colombia'],
		explanation: 'Coffea arabica still grows wild in the forests of south-west Ethiopia.'
	},
	{
		type: 'true_false',
		prompt:
			'In the legend, a goat herder named Kaldi noticed his goats dancing after eating coffee cherries.',
		truth: true
	},
	{
		type: 'single',
		prompt: 'What is the traditional Ethiopian clay coffee pot called?',
		answers: ['*Jebena', 'Sini', 'Rekebot', 'Mitad'],
		explanation: 'The jebena boils the coffee; sini are the small cups; the rekebot is the tray.'
	},
	{
		type: 'multiple',
		prompt: 'Which of these are coffee-growing regions of Ethiopia?',
		answers: ['*Yirgacheffe', '*Sidama', '*Harar', 'Kona', 'Antigua'],
		points: 2,
		partialCredit: true,
		explanation: 'Kona is in Hawaii and Antigua in Guatemala.'
	},
	{
		type: 'single',
		prompt: 'In the coffee ceremony, what is the first round of coffee called?',
		answers: ['*Abol', 'Tona', 'Baraka', 'Buna'],
		explanation: 'The three rounds are abol, tona and baraka.'
	},
	{
		type: 'single',
		prompt: 'What does “buna” mean in Amharic?',
		answers: ['*Coffee', 'Tea', 'Bread', 'Water']
	},
	{
		type: 'multiple',
		prompt: 'Which of these are ways of processing coffee cherries?',
		answers: ['*Washed', '*Natural (sun-dried)', '*Honey', 'Steamed'],
		points: 2,
		explanation: 'Steaming is not a processing method; the other three are.'
	},
	{
		type: 'true_false',
		prompt: 'Roasting coffee darker always gives it more caffeine.',
		truth: false,
		explanation: 'Roasting barely changes caffeine; by weight, dark roasts have slightly less.'
	},
	{
		type: 'single',
		prompt: 'In which city is the Kebena coffee museum?',
		answers: ['*Jimma', 'Addis Ababa', 'Gondar', 'Bahir Dar']
	}
];

const SLOTS = ['A', 'B', 'C', 'D', 'E', 'F'];

export async function seed() {
	if ((await db.select({ id: s.quiz.id }).from(s.quiz).limit(1)).length) {
		console.log('  quiz: already there, nothing added');
		return;
	}
	let levelId = 0;
	for (const [i, level] of LEVELS.entries()) {
		const [res] = await db.insert(s.quizLevel).values({ ...level, sortOrder: i + 1 });
		if (i === 0) levelId = res.insertId;
	}
	const [q] = await db.insert(s.quiz).values({
		slug: 'coffee-basics',
		levelId,
		title: {
			en: 'Coffee basics',
			am: 'የቡና መሰረታዊ ነገሮች',
			om: 'Bu’uura bunaa',
			ar: 'أساسيات القهوة',
			it: 'Le basi del caffè',
			fr: 'Les bases du café'
		},
		intro: {
			en: 'Nine questions on where coffee comes from and how Ethiopia drinks it. Pass to earn your certificate.'
		},
		passPercent: 70,
		retryWaitMinutes: 0,
		rewardText: {
			en: 'A free macchiato at the Kebena café — show your certificate at the counter.'
		},
		rewardKind: 'percent',
		rewardValue: 10,
		rewardAppliesTo: ['product'],
		rewardValidDays: 30,
		sortOrder: 1
	});
	for (const [i, question] of QUESTIONS.entries()) {
		const [res] = await db.insert(s.quizQuestion).values({
			quizId: q.insertId,
			type: question.type,
			prompt: { en: question.prompt },
			explanation: question.explanation ? { en: question.explanation } : null,
			points: question.points ?? 1,
			partialCredit: question.partialCredit ?? false,
			sortOrder: i + 1
		});
		const options =
			question.type === 'true_false'
				? [
						{ slot: 'A', text: null, isCorrect: question.truth === true },
						{ slot: 'B', text: null, isCorrect: question.truth === false }
					]
				: (question.answers ?? []).map((a, j) => ({
						slot: SLOTS[j],
						text: { en: a.replace(/^\*/, '') },
						isCorrect: a.startsWith('*')
					}));
		await db.insert(s.quizOption).values(options.map((o) => ({ ...o, questionId: res.insertId })));
	}
	console.log(`  quiz: ${LEVELS.length} levels and 1 quiz of ${QUESTIONS.length} questions`);
}
