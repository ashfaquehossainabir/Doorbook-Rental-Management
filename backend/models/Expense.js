import mongoose from 'mongoose';

export const EXPENSE_KINDS = ['repair', 'utilities', 'staff', 'tax', 'loan', 'insurance', 'cleaning', 'other'];

// Something the landlord pays.
const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true },
    property: { type: mongoose.ObjectId, ref: 'Property' },
    repair: { type: mongoose.ObjectId, ref: 'Repair' },
    kind: { type: String, enum: EXPENSE_KINDS, default: 'other' },
    title: { type: String, required: true },
    amount: { type: Number, required: true },
    date: { type: String, required: true }, // bill date, or the due date while unpaid
    paidOn: String,
    vendor: String,
    note: String,
    repeat: { type: Boolean, default: false }, // the newest one in a monthly series carries this
    series: mongoose.ObjectId,
    day: Number,
    key: String,
  },
  { timestamps: true }
);
schema.index({ account: 1, date: -1 });
schema.index({ key: 1 }, { unique: true, partialFilterExpression: { key: { $exists: true } } });
schema.index({ repair: 1 }, { unique: true, partialFilterExpression: { repair: { $exists: true } } });

export default mongoose.model('Expense', schema);
