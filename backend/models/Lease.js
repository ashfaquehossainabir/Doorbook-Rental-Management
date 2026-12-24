import mongoose from 'mongoose';

const line = new mongoose.Schema({ label: { type: String, required: true }, amount: { type: Number, required: true } }, { _id: false });

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true, index: true },
    property: { type: mongoose.ObjectId, ref: 'Property', required: true },
    unit: { type: mongoose.ObjectId, ref: 'Unit', required: true },
    tenant: { type: mongoose.ObjectId, ref: 'Tenant', required: true },
    start: { type: String, required: true },
    end: String, // agreed end; rent keeps running until the tenant is moved out
    rent: { type: Number, required: true },
    nextRent: { amount: Number, from: String }, // an agreed change, from a coming month
    extras: { type: [line], default: [] }, // fixed charges billed every month with the rent
    dueDay: { type: Number, default: 10 },
    deposit: { type: Number, default: 0 },
    prorate: { type: Boolean, default: true },
    billFrom: { type: String, required: true }, // first month Doorbook bills
    billedThrough: String,
    status: { type: String, enum: ['active', 'ended'], default: 'active' },
    endedOn: String,
    settlement: { unpaid: Number, deductions: { type: [line], default: undefined }, credit: Number, refund: Number, note: String },
    // Kept up to date by settle() in utils/billing.js
    balance: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
    rev: { type: Number, default: 0 },
  },
  { timestamps: true }
);
// One active lease for a unit, and one for a tenant, even if two requests arrive together.
schema.index({ unit: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
schema.index({ tenant: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });

export default mongoose.model('Lease', schema);
