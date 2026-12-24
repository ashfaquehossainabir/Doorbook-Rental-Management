import nodemailer from 'nodemailer';

const { SMTP_HOST, SMTP_PORT = 587, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;

const transport = SMTP_HOST
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: Number(SMTP_PORT),
      secure: Number(SMTP_PORT) === 465,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    })
  : null;

export async function sendResetEmail(user, link) {
  if (!transport) {
    if (process.env.NODE_ENV === 'production') {
      console.error('Password reset requested, but SMTP_HOST is not set. No email was sent.');
    } else {
      console.log(`\nPassword reset link for ${user.email} (SMTP is not set up):\n${link}\n`);
    }
    return;
  }
  await transport.sendMail({
    from: MAIL_FROM || SMTP_USER,
    to: user.email,
    subject: 'Reset your Doorbook password',
    text: `Hello ${user.name},\n\nOpen this link to choose a new password. It works once and expires in 30 minutes.\n\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
  });
}
