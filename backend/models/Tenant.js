import mongoose from 'mongoose';

const schema = new mongoose.Schema(
  {
    account: { type: mongoose.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: String,
    idNumber: String,
    occupation: String,
    people: { type: Number, default: 1 },
    permanentAddress: String,
    emergencyName: String,
    emergencyPhone: String,
    notes: String, // private to the landlord
    inviteHash: { type: String, select: false, index: true, sparse: true },
    inviteExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

export default mongoose.model('Tenant', schema);
