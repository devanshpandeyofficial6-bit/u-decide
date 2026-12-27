const express = require('express');
const mongoose = require('mongoose');
const Message = require('./message.model');
const { inspectMessageSafety } = require('./scamGuard');
const { cacheGet, cacheSet, cacheDel } = require('./platform/redis');
const { writeLimiter } = require('./platform/rateLimiter');
const { idempotency } = require('./platform/idempotency');
const { logger } = require('./platform/logger');
const { authenticate, sanitizeText, parsePagination } = require('./platform/security');

const router = express.Router();

// Send a message or bargain offer (authenticated, idempotent, cache-invalidating)
router.post('/messages', authenticate, writeLimiter, idempotency('chat-send'), async (req, res) => {
  try {
    const senderId = String(req.user.userId);
    const listingId = sanitizeText(req.body?.listingId, 64);
    const receiverId = sanitizeText(req.body?.receiverId, 64);
    const text = sanitizeText(req.body?.text, 2000);
    const { type, amount } = req.body || {};

    if (!listingId || !receiverId || !text) {
      return res.status(400).json({ error: 'listingId, receiverId, and text are required' });
    }
    if (senderId === receiverId) {
      return res.status(400).json({ error: 'You cannot message yourself' });
    }

    const safety = inspectMessageSafety(text);
    const payload = {
      listingId,
      senderId,
      receiverId,
      text,
      safetyLevel: safety.safetyLevel,
      safetyReasons: safety.safetyReasons,
    };
    if (type === 'offer') {
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
        return res.status(400).json({ error: 'A valid positive amount is required for an offer' });
      }
      payload.type = 'offer';
      payload.amount = numericAmount;
      payload.status = 'pending';
    }

    const message = await Message.create(payload);
    await Promise.allSettled([
      cacheDel(`chat:convs:${senderId}`),
      cacheDel(`chat:convs:${receiverId}`),
    ]);

    res.status(201).json(message);
  } catch (err) {
    logger.error('chat_send_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Receiver accepts or rejects a bargain offer (RBAC: receiver or admin)
router.patch('/messages/:messageId/respond', authenticate, writeLimiter, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.messageId)) {
      return res.status(400).json({ error: 'Invalid messageId' });
    }

    const status = sanitizeText(req.body?.status, 20).toLowerCase();
    if (!['accepted', 'rejected'].includes(status)) {
      return res.status(400).json({ error: "status must be 'accepted' or 'rejected'" });
    }

    const message = await Message.findById(req.params.messageId).maxTimeMS(5000);
    if (!message) return res.status(404).json({ error: 'Message not found' });
    if (message.type !== 'offer') return res.status(400).json({ error: 'This message is not an offer' });
    if (message.receiverId !== String(req.user.userId) && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Only the recipient can respond to this offer' });
    }
    if (message.status !== 'pending') {
      return res.status(409).json({ error: `This offer was already ${message.status}` });
    }

    message.status = status;
    await message.save();
    await Promise.allSettled([
      cacheDel(`chat:convs:${message.senderId}`),
      cacheDel(`chat:convs:${message.receiverId}`),
    ]);

    res.json(message);
  } catch (err) {
    logger.error('chat_respond_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get conversation between two users (RBAC participant check + paginated)
router.get('/messages/:listingId/:userA/:userB', authenticate, async (req, res) => {
  try {
    const listingId = sanitizeText(req.params.listingId, 64);
    const userA = sanitizeText(req.params.userA, 64);
    const userB = sanitizeText(req.params.userB, 64);
    const me = String(req.user.userId);

    if (me !== userA && me !== userB && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { limit, offset } = parsePagination(req.query, 100, 200);
    const messages = await Message.find({
      listingId,
      $or: [
        { senderId: userA, receiverId: userB },
        { senderId: userB, receiverId: userA },
      ],
    })
      .sort({ createdAt: 1 })
      .skip(offset)
      .limit(limit)
      .lean()
      .maxTimeMS(5000);

    res.json(messages);
  } catch (err) {
    logger.error('chat_fetch_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Conversations list via MongoDB aggregation pipeline (eliminates full-history JS scan) + Redis cache
router.get('/conversations/:userId', authenticate, async (req, res) => {
  try {
    const userId = sanitizeText(req.params.userId, 64);
    if (String(req.user.userId) !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { limit } = parsePagination(req.query, 50, 100);
    const cacheKey = `chat:convs:${userId}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cached);
    }

    const conversations = await Message.aggregate([
      {
        $match: {
          $or: [{ senderId: userId }, { receiverId: userId }],
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $addFields: {
          partner: {
            $cond: [{ $eq: ['$senderId', userId] }, '$receiverId', '$senderId'],
          },
        },
      },
      {
        $group: {
          _id: { listingId: '$listingId', partner: '$partner' },
          listingId: { $first: '$listingId' },
          partner: { $first: '$partner' },
          lastMessage: { $first: '$text' },
          lastType: { $first: '$type' },
          lastAmount: { $first: '$amount' },
          lastStatus: { $first: '$status' },
          at: { $first: '$createdAt' },
          messageCount: { $sum: 1 },
        },
      },
      { $sort: { at: -1 } },
      { $limit: limit },
      { $project: { _id: 0 } },
    ]).option({ maxTimeMS: 5000 });

    await cacheSet(cacheKey, conversations, 15);
    res.setHeader('X-Cache', 'MISS');
    res.json(conversations);
  } catch (err) {
    logger.error('chat_conversations_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
