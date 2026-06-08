'use strict';

const { Notification } = require('electron');

class NotificationService {
  constructor() {
    this._reminders = new Map(); // id -> { timeoutId, message, fireAt }
    this._nextId = 1;
  }

  /**
   * Show an immediate notification.
   */
  send(title, body) {
    if (!Notification.isSupported()) return;
    const n = new Notification({ title, body, silent: false });
    n.show();
  }

  /**
   * Schedule a reminder after delayMs milliseconds.
   * Returns { id, scheduledAt, fireAt }
   */
  scheduleReminder(message, delayMs) {
    const id = this._nextId++;
    const scheduledAt = Date.now();
    const fireAt = scheduledAt + delayMs;

    const timeoutId = setTimeout(() => {
      this.send('⏰ ARIA Reminder', message);
      this._reminders.delete(id);
    }, delayMs);

    this._reminders.set(id, { timeoutId, message, fireAt, scheduledAt });

    return { id, scheduledAt, fireAt };
  }

  /**
   * Cancel a pending reminder by id.
   */
  cancelReminder(id) {
    const reminder = this._reminders.get(id);
    if (!reminder) return false;
    clearTimeout(reminder.timeoutId);
    this._reminders.delete(id);
    return true;
  }

  /**
   * List all pending reminders.
   */
  getReminders() {
    const now = Date.now();
    return Array.from(this._reminders.entries()).map(([id, r]) => ({
      id,
      message: r.message,
      fireAt: r.fireAt,
      remainingMs: Math.max(0, r.fireAt - now),
    }));
  }
}

module.exports = new NotificationService();
