const Settings = require('../models/Settings');

async function getAll(_req, res) {
  res.json(await Settings.getSingleton());
}

/** Merges `patch` into nested settings groups, so partial updates keep other keys. */
async function update(groups) {
  const s = await Settings.getSingleton();
  for (const [key, value] of Object.entries(groups)) {
    if (value === undefined) continue;
    if (value && typeof value === 'object') {
      const current = s[key] && s[key].toObject ? s[key].toObject() : s[key] || {};
      s.set(key, { ...current, ...value });
    } else {
      s.set(key, value);
    }
  }
  await s.save();
  return s;
}

async function updateGeneral(req, res) {
  const { siteName, siteDescription, contactEmail, supportPhone } = req.body;
  const s = await Settings.getSingleton();
  s.set({ siteName, siteDescription, contactEmail, supportPhone });
  await s.save();
  res.json(s);
}

async function updateFeatures(req, res) {
  res.json(await update({ featureToggles: req.body.featureToggles }));
}

async function updateNotifications(req, res) {
  res.json(await update({ notificationSettings: req.body.notificationSettings, emailSettings: req.body.emailSettings }));
}

async function updatePayment(_req, res) {
  // Currency is validated as INR; the 5% convenience fee is fixed in code and not editable.
  res.json(await update({ paymentSettings: { currency: 'INR' } }));
}

async function reset(_req, res) {
  await Settings.deleteOne({ key: 'global' });
  res.json(await Settings.getSingleton());
}

module.exports = { getAll, updateGeneral, updateFeatures, updateNotifications, updatePayment, reset };
