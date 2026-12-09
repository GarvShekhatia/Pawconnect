import { env } from '../config/env.js';
import { mailTransporter } from '../config/mail.js';

export function createMailService(transporter = mailTransporter) {
  return {
    async sendVerificationEmail({ to, fullName, token }) {
      const verifyUrl = `${env.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
      await transporter.sendMail({
        from: env.mail.from,
        to,
        subject: 'Verify your PawConnect email address',
        text: `Hi ${fullName},\n\nPlease verify your PawConnect email by visiting:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
        html: `<p>Hi ${fullName},</p><p>Please verify your PawConnect email by clicking <a href="${verifyUrl}">Verify Email</a>.</p><p>Or copy this link: ${verifyUrl}</p><p>This link expires in 24 hours.</p>`,
      });
    },
  };
}

export const defaultMailService = createMailService();
