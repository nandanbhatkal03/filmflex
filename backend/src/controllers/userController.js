const bcrypt = require('bcrypt');
const User = require('../models/User');
const { randomToken } = require('../utils/tokens');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const { signToken } = require('../middleware/auth');
const session = require('../utils/session');

const publicUser = (user) => ({ _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role });

/** Starts a session in an HttpOnly cookie. The token itself is never sent in the body. */
function startSession(req, res, user, scope) {
  const csrfToken = session.issueSession(req, res, signToken(user), scope);
  return { ...publicUser(user), csrfToken };
}

// A real bcrypt hash of a random string: failed logins for unknown emails take
// as long as real ones, so response times don't reveal which emails exist.
let dummyHash = null;
const getDummyHash = async () => (dummyHash ||= await bcrypt.hash(randomToken(16), 12));

async function checkCredentials(email, password) {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    await bcrypt.compare(password, await getDummyHash());
    return null;
  }
  return (await user.matchPassword(password)) ? user : null;
}

async function register(req, res) {
  const { name, email, password } = req.body; // role is not accepted from clients
  if (await User.exists({ email })) throw ApiError.conflict('An account with this email already exists');
  const user = await User.create({ name, email, password, role: 'user' });
  res.status(201).json(startSession(req, res, user, 'user'));
}

async function login(req, res) {
  const user = await checkCredentials(req.body.email, req.body.password);
  if (!user) throw ApiError.unauthorized('Invalid email or password');
  res.json(startSession(req, res, user, 'user'));
}

async function adminLogin(req, res) {
  const user = await checkCredentials(req.body.email, req.body.password);
  if (!user || user.role !== 'admin') throw ApiError.unauthorized('Invalid admin credentials');
  res.json(startSession(req, res, user, 'admin'));
}

/** Who is logged in for this scope (cookie), plus the CSRF token the app needs for writes. */
async function getSession(req, res) {
  res.json({ ...publicUser(req.user), csrfToken: session.ensureCsrf(req, res) });
}

async function logout(req, res) {
  session.clearSession(res, session.scopeOf(req));
  res.json({ message: 'Logged out' });
}

async function profilePayload(user) {
  const now = new Date();
  const confirmed = await Booking.find({ userId: user._id, status: 'confirmed' })
    .select('showtimeId')
    .populate('showtimeId', 'startsAt');
  const moviesWatched = confirmed.filter((b) => b.showtimeId && b.showtimeId.startsAt <= now).length;
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    location: user.location,
    profilePicture: user.profilePicture,
    dateOfBirth: user.dateOfBirth,
    role: user.role,
    membershipType: user.membershipType,
    loyaltyPoints: user.loyaltyPoints,
    totalBookings: confirmed.length,
    moviesWatched,
    createdAt: user.createdAt,
  };
}

async function getProfile(req, res) {
  res.json(await profilePayload(req.user));
}

async function updateProfile(req, res) {
  const { name, email, phone, location, dateOfBirth } = req.body;
  const user = req.user;
  if (email && email !== user.email) {
    if (await User.exists({ email, _id: { $ne: user._id } })) {
      throw ApiError.conflict('An account with this email already exists');
    }
    user.email = email;
  }
  if (name !== undefined) user.name = name;
  if (phone !== undefined) user.phone = phone;
  if (location !== undefined) user.location = location;
  if (dateOfBirth !== undefined) {
    if (dateOfBirth && (dateOfBirth > new Date() || dateOfBirth.getFullYear() < 1900)) {
      throw ApiError.badRequest('Enter a valid date of birth');
    }
    user.dateOfBirth = dateOfBirth || null;
  }
  await user.save();
  res.json(await profilePayload(user));
}

async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  if (!(await user.matchPassword(req.body.currentPassword))) {
    throw ApiError.badRequest('Current password is incorrect');
  }
  user.password = req.body.newPassword;
  user.tokenVersion = (user.tokenVersion || 0) + 1; // logs out every other session
  await user.save();
  // This session continues with a fresh cookie; every other session is now invalid.
  const { csrfToken } = startSession(req, res, user, session.scopeOf(req));
  res.json({ message: 'Password changed. Other sessions have been logged out.', csrfToken });
}

module.exports = { register, login, adminLogin, getSession, logout, getProfile, updateProfile, changePassword };
