import 'dotenv/config';

const apiKey = process.env.RESEND_API_KEY;
const from = process.env.EMAIL_FROM || 'noreply@iswi.co.za';
const to = process.argv[2] || 'delivered+iswi-staging@resend.dev';

if (!apiKey) {
  throw new Error('RESEND_API_KEY is not set');
}

const response = await fetch('https://api.resend.com/emails', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    from,
    to,
    subject: 'Iswi staging resend smoke test',
    text: 'Testing the Iswi staging verification email path.',
  }),
});

const body = await response.text();
console.log(JSON.stringify({ status: response.status, from, to, body }, null, 2));

if (!response.ok) {
  process.exitCode = 1;
}
