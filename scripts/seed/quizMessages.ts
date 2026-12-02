/**
 * The email a quiz certificate goes out in (`quiz.certificate`), in every language. Editable
 * afterwards in Admin › Message templates. `{{reward}}` is written by the app in the winner's
 * language, one line per reward, and is empty when the quiz gives none.
 *
 * Safe to run again and on a live database: a template already there is left as staff last wrote
 * it. Run it alone with `tsx --env-file=.env scripts/seed/one.ts quizMessages`.
 */
import { db, schema as s } from './db.ts';

const reward = '<p style="white-space:pre-line">{{reward}}</p>';

const WORDING: Record<string, [subject: string, body: string]> = {
	en: [
		'Your Kebena coffee certificate',
		`<p>Congratulations, {{name}}! You passed “{{quiz_title}}” ({{level}}) with {{percent}}%.</p><p>Here is your certificate, number {{certificate_number}}: {{certificate_url}}</p>${reward}<p>Anyone can check it is genuine by scanning its QR code.</p>`
	],
	am: [
		'የቀበና የቡና የምስክር ወረቀትዎ',
		`<p>እንኳን ደስ አለዎት {{name}}! «{{quiz_title}}» ({{level}}) ጥያቄን በ{{percent}}% አልፈዋል።</p><p>የምስክር ወረቀትዎ፣ ቁጥር {{certificate_number}}፦ {{certificate_url}}</p>${reward}<p>ማንም ሰው QR ኮዱን በመቃኘት ትክክለኛነቱን ማረጋገጥ ይችላል።</p>`
	],
	om: [
		'Ragaa buna Kebena kee',
		`<p>Baga gammadde, {{name}}! Gaaffii “{{quiz_title}}” ({{level}}) {{percent}}%n darbiteetta.</p><p>Ragaan kee, lakkoofsa {{certificate_number}}: {{certificate_url}}</p>${reward}<p>Namni kamiyyuu koodii QR isaa iskaan gochuun dhugaa ta'uu isaa mirkaneessuu danda'a.</p>`
	],
	ar: [
		'شهادتك من كبينا للقهوة',
		`<p>تهانينا يا {{name}}! لقد اجتزت اختبار «{{quiz_title}}» ({{level}}) بنتيجة {{percent}}%.</p><p>إليك شهادتك، رقم {{certificate_number}}: {{certificate_url}}</p>${reward}<p>يستطيع أي شخص التحقق من أصالتها بمسح رمز QR الخاص بها.</p>`
	],
	it: [
		'Il tuo certificato del caffè Kebena',
		`<p>Complimenti, {{name}}! Hai superato «{{quiz_title}}» ({{level}}) con il {{percent}}%.</p><p>Ecco il tuo certificato, numero {{certificate_number}}: {{certificate_url}}</p>${reward}<p>Chiunque può verificarne l'autenticità scansionando il codice QR.</p>`
	],
	fr: [
		'Votre certificat café Kebena',
		`<p>Félicitations, {{name}} ! Vous avez réussi « {{quiz_title}} » ({{level}}) avec {{percent}} %.</p><p>Voici votre certificat, numéro {{certificate_number}} : {{certificate_url}}</p>${reward}<p>Chacun peut vérifier son authenticité en scannant son code QR.</p>`
	]
};

export async function seed() {
	const rows = Object.entries(WORDING).map(([locale, [subject, body]]) => ({
		key: 'quiz.certificate',
		channel: 'email' as const,
		locale,
		subject,
		body
	}));
	const have = new Set(
		(
			await db
				.select({
					channel: s.notificationTemplate.channel,
					locale: s.notificationTemplate.locale,
					key: s.notificationTemplate.key
				})
				.from(s.notificationTemplate)
		).map((t) => `${t.key}|${t.channel}|${t.locale}`)
	);
	const missing = rows.filter((r) => !have.has(`${r.key}|${r.channel}|${r.locale}`));
	if (missing.length) await db.insert(s.notificationTemplate).values(missing);
	console.log(
		`  quiz message templates: ${missing.length} added, ${rows.length - missing.length} already there`
	);
}
