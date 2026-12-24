import mongoose from 'mongoose';

// One landlord's books. Everything else belongs to an account.
const schema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    phone: String,
    address: String,
    currency: { type: String, default: 'BDT' },
    timezone: { type: String, default: 'Asia/Dhaka' },
    dueDay: { type: Number, default: 10 }, // suggested due day for new leases
    lateFee: {
      on: { type: Boolean, default: false },
      amount: { type: Number, default: 500 },
      graceDays: { type: Number, default: 5 },
      since: String, // rent due before this date never gets a late fee
    },
    rates: { type: Map, of: Number, default: () => ({}) }, // last meter rate used for each bill type
    payInfo: { type: String, default: '' }, // how tenants should pay, shown in their portal
    emergency: { type: String, default: '' },
    reminder: { type: String, default: 'Hello {name}, this is a reminder that {amount} is due for {unit}, {property}. Thank you. {landlord}' },
    receiptSeq: { type: Number, default: 1000 },
    repairSeq: { type: Number, default: 100 },
  },
  { timestamps: true }
);

export default mongoose.model('Account', schema);
