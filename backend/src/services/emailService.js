const nodemailer = require('nodemailer');
const { config } = require('../config/env');
const { formatINR } = require('../utils/format');
const log = require('../utils/logger').forArea('email');

let transporterPromise = null;
let lastPreviewUrl = null;

async function buildTransporter() {
  const e = config.email;
  switch (e.provider) {
    case 'none':
      return null;
    case 'gmail':
      if (!e.user || !e.password) return null;
      return nodemailer.createTransport({ service: 'gmail', auth: { user: e.user, pass: e.password } });
    case 'smtp':
      if (!e.host) return null;
      return nodemailer.createTransport({
        host: e.host,
        port: e.port,
        secure: e.port === 465,
        auth: e.user ? { user: e.user, pass: e.password } : undefined,
      });
    case 'ethereal':
    default: {
      // Ethereal is a free fake SMTP service: messages are captured, never delivered,
      // and can be viewed at the preview URL logged below.
      if (e.user && e.password) {
        return nodemailer.createTransport({ host: 'smtp.ethereal.email', port: 587, auth: { user: e.user, pass: e.password } });
      }
      const account = await nodemailer.createTestAccount();
      log.info(`Ethereal test inbox created: ${account.user} (log in at https://ethereal.email with password ${account.pass})`);
      return nodemailer.createTransport({ host: account.smtp.host, port: account.smtp.port, secure: account.smtp.secure, auth: { user: account.user, pass: account.pass } });
    }
  }
}

function getTransporter() {
  if (!transporterPromise) {
    transporterPromise = buildTransporter().catch((err) => {
      log.warn({ provider: config.email.provider, err }, 'could not set up the email transport');
      transporterPromise = null;
      return null;
    });
  }
  return transporterPromise;
}

/** Sends an email. Never throws: email problems must not break bookings or resets. */
async function send({ to, subject, text, html }) {
  try {
    const transporter = await getTransporter();
    if (!transporter) return { sent: false, reason: 'email not configured' };
    const info = await transporter.sendMail({ from: config.email.from, to, subject, text, html });
    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) {
      lastPreviewUrl = preview;
      log.info({ subject, to, preview }, 'email sent to the Ethereal test inbox');
    }
    return { sent: true, preview: preview || null };
  } catch (err) {
    log.warn({ subject, to, err }, 'email not sent');
    return { sent: false, reason: err.message };
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

async function sendPasswordReset(user, resetUrl) {
  if (config.email.provider === 'none' && !config.isProd) {
    log.info({ to: user.email, resetUrl }, 'password reset link (EMAIL_PROVIDER=none, development only)');
  }
  return send({
    to: user.email,
    subject: 'Reset your FilmFlex password',
    text: `Hi ${user.name},\n\nReset your password using this link (valid for 1 hour):\n${resetUrl}\n\nIf you didn't ask for this, ignore this email.`,
    html: `<p>Hi ${escapeHtml(user.name)},</p><p>Reset your password using the link below (valid for 1 hour):</p><p><a href="${escapeHtml(resetUrl)}">Reset password</a></p><p>If you didn't ask for this, ignore this email.</p>`,
  });
}

async function sendBookingConfirmation(booking, { movie, theater, showtime, footer }) {
  const lines = [
    `Confirmation code: ${booking.confirmationCode}`,
    `Movie: ${movie.title}`,
    `Theater: ${theater.name}, ${theater.location}`,
    `Show: ${showtime.date} at ${showtime.time}, Screen ${showtime.screen}`,
    `Seats: ${booking.seats.join(', ')}`,
    `Tickets: ${formatINR(booking.subtotal)}`,
    `Convenience fee (${config.convenienceFeePercent}%): ${formatINR(booking.convenienceFee)}`,
    booking.discount ? `Discount (${booking.promoCode}): -${formatINR(booking.discount)}` : null,
    `Total paid: ${formatINR(booking.totalAmount)}`,
  ].filter(Boolean);
  return send({
    to: booking.customerEmail,
    subject: `FilmFlex booking confirmed: ${movie.title} (${booking.confirmationCode})`,
    text: `Hi ${booking.customerName},\n\nYour booking is confirmed.\n\n${lines.join('\n')}\n\n${footer || ''}`,
    html: `<p>Hi ${escapeHtml(booking.customerName)},</p><p>Your booking is confirmed.</p><ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul><p style="color:#888">${escapeHtml(footer || '')}</p>`,
  });
}

async function sendCancellation(booking, { movie, refunded }) {
  return send({
    to: booking.customerEmail,
    subject: `FilmFlex booking cancelled (${booking.confirmationCode})`,
    text: `Hi ${booking.customerName},\n\nYour booking for ${movie.title} (seats ${booking.seats.join(', ')}) has been cancelled.${refunded ? ` A full refund of ${formatINR(booking.totalAmount)} has been requested and should reach you in 5-10 working days.` : ''}`,
  });
}

module.exports = {
  send,
  sendPasswordReset,
  sendBookingConfirmation,
  sendCancellation,
  getLastPreviewUrl: () => lastPreviewUrl,
  _reset: () => { transporterPromise = null; },
};
