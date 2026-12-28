const mongoose = require('mongoose');
// Native bcrypt hashes on libuv's thread pool, so logins don't block the event loop.
// Hashes made earlier by bcryptjs ($2a$) verify unchanged.
const bcrypt = require('bcrypt');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    password: { type: String, required: true, select: false },
    phone: { type: String, trim: true, default: '' },
    location: { type: String, trim: true, default: '' },
    profilePicture: { type: String, default: '' },
    dateOfBirth: { type: Date, default: null },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    membershipType: { type: String, default: 'Regular' },
    loyaltyPoints: { type: Number, default: 0 },
    // Incremented on password change/reset: JWTs carrying an older version are rejected.
    tokenVersion: { type: Number, default: 0 },
    resetPasswordTokenHash: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
});

userSchema.methods.matchPassword = function matchPassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.set('toJSON', {
  transform(_doc, ret) {
    delete ret.password;
    delete ret.tokenVersion;
    delete ret.resetPasswordTokenHash;
    delete ret.resetPasswordExpires;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
