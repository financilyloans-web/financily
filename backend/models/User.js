const mongoose = require('mongoose');

// A person who signed in with Google. Keyed by the Firebase UID so the same
// account is reused on every login; leads/applications can reference it later.
const UserSchema = new mongoose.Schema({
  firebaseUid:   { type: String, required: true, unique: true, index: true },
  email:         { type: String, index: true, lowercase: true, trim: true },
  name:          { type: String, trim: true },
  picture:       { type: String },
  provider:      { type: String, default: 'google' },
  emailVerified: { type: Boolean, default: false },
  mobile:        { type: String },
  signInCount:   { type: Number, default: 1 },
  lastLoginAt:   { type: Date, default: Date.now }
}, { timestamps: true });

module.exports = mongoose.models.User || mongoose.model('User', UserSchema);
