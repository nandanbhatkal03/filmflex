const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const { config } = require('../config/env');
const { randomToken, sha256 } = require('../utils/tokens');
const email = require('../services/emailService');

const RESET_TTL_MS = 60 * 60 * 1000;
const GENERIC = 'If that email is registered, a reset link has been sent.';

async function forgotPassword(req, res) {
  const user = await User.findOne({ email: req.body.email });
  if (user) {
    const token = randomToken(32);
    user.resetPasswordTokenHash = sha256(token);
    user.resetPasswordExpires = new Date(Date.now() + RESET_TTL_MS);
    await user.save();
    const url = `${config.frontendUrls[0]}/reset-password?token=${token}`;
    // Not awaited: the response time must not reveal whether the email exists.
    email.sendPasswordReset(user, url);
  }
  res.json({ message: GENERIC });
}

function findByToken(token) {
  return User.findOne({
    resetPasswordTokenHash: sha256(token),
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordTokenHash +resetPasswordExpires');
}

async function validateToken(req, res) {
  const token = req.params.token;
  const valid = /^[a-f0-9]{64}$/.test(token) && Boolean(await findByToken(token));
  res.json({ valid });
}

async function resetPassword(req, res) {
  const user = await findByToken(req.body.token);
  if (!user) throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.');
  user.password = req.body.password;
  user.resetPasswordTokenHash = undefined;
  user.resetPasswordExpires = undefined;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // logs out every session
  await user.save();
  res.json({ message: 'Your password has been reset. Please log in.' });
}

module.exports = { forgotPassword, validateToken, resetPassword };
