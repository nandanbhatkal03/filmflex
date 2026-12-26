/** 456000 -> "₹4,56,000" */
function formatINR(value) {
  return `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`;
}

/** 1234 -> "1,234" */
function formatCount(value) {
  return Math.round(Number(value) || 0).toLocaleString('en-IN');
}

/** "₹350", "350", 350 -> 350; anything else -> null */
function parseAmount(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/[₹,\s]/g, '').replace(/^rs\.?/i, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "rahul@gmail.com" -> "r***@gmail.com" */
function maskEmail(email) {
  if (!email || !email.includes('@')) return email ? '***' : email;
  const [local, domain] = email.split('@');
  return `${local[0]}***@${domain}`;
}

/** "9876543210" -> "******3210" */
function maskPhone(phone) {
  if (!phone) return phone;
  const digits = String(phone);
  return digits.length <= 4 ? '****' : '*'.repeat(digits.length - 4) + digits.slice(-4);
}

module.exports = { formatINR, formatCount, parseAmount, escapeRegex, maskEmail, maskPhone };
