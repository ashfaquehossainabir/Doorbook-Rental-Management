import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, ref: 'Account', required: true, index: true },
    role: { type: String, enum: ['landlord', 'tenant'], required: true },
    tenant: { type: mongoose.ObjectId, ref: 'Tenant' }, // set for tenant logins only
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true, select: false },
    phone: String,
    tokenVersion: { type: Number, default: 0, select: false }, // raised to sign out every device
    resetHash: { type: String, select: false },
    resetExpires: { type: Date, select: false },
    lastLoginAt: Date,
  },
  { timestamps: true }
);
schema.index({ tenant: 1 }, { unique: true, partialFilterExpression: { tenant: { $exists: true } } });

schema.pre('save', async function hashPassword() {
  if (this.isModified('password')) this.password = await bcrypt.hash(this.password, 11);
});
schema.methods.checkPassword = function checkPassword(plain) {
  return bcrypt.compare(plain, this.password);
};

export default mongoose.model('User', schema);
