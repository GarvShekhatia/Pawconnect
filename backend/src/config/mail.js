import nodemailer from 'nodemailer';
import { env } from './env.js';

export const mailTransporter = nodemailer.createTransport({
  host: env.mail.host,
  port: env.mail.port,
  secure: false,
});
