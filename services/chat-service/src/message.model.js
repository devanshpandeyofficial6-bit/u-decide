const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
  listingId: { type: String, required: true, index: true },
  senderId: { type: String, required: true },
  receiverId: { type: String, required: true },
  text: { type: String, required: true, maxlength: 2000 },
  type: { type: String, enum: ['text', 'offer'], default: 'text' },
  amount: { type: Number, min: 1 },
  status: { type: String, enum: ['pending', 'accepted', 'rejected'] },
  safetyLevel: { type: String, enum: ['none', 'caution', 'high'], default: 'none' },
  safetyReasons: { type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },
});

messageSchema.index({ listingId: 1, senderId: 1, receiverId: 1, createdAt: 1 });
messageSchema.index({ senderId: 1, createdAt: -1 });
messageSchema.index({ receiverId: 1, createdAt: -1 });

module.exports = mongoose.model('Message', messageSchema);
