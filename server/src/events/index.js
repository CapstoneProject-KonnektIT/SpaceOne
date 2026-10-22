const { EventEmitter } = require('node:events');
const crypto = require('crypto');

const bus = new EventEmitter();

// Allow up to 50 module subscribers without warning
bus.setMaxListeners(50);

/**
 * Emit an activity event to the shared in-process event bus
 * Automatically generates a unique eventId and occurredAt timestamp
 */
const emitActivity = (name, payload = {}) => {
  const event = {
    eventId: crypto.randomUUID(),
    name,
    occurredAt: new Date(),
    ...payload
  };

  bus.emit(name, event);
  return event;
};

/**
 * Register a listener for an activity event
 * Note: Handlers should be designed to be idempotent
 */
const onActivity = (name, handler) => {
  bus.on(name, handler);
};

module.exports = {
  bus,
  emitActivity,
  onActivity
};
