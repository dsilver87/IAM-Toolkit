// Pass text from one tool to another. The receiving tool may not have been opened yet, so a value waits until it subscribes.
const pending = new Map(), subs = new Map();
export function send(key, value) { const f = subs.get(key); if (f) f(value); else pending.set(key, value); }
export function receive(key, cb) { subs.set(key, cb); if (pending.has(key)) { const v = pending.get(key); pending.delete(key); cb(v); } }
