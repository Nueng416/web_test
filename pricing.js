// Shared by the browser and the local order server. All prices are in LAK.
const Melo = {
  unitPrice(count) {
    return count >= 5 ? 12000 : count >= 3 ? 13500 : 15000;
  },
  maxCount: 50,
  // Only accept map pins and Google Maps share links. Never fetch a customer URL on the server.
  mapUrl(value) {
    const pin = value.trim().match(/^(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/);
    if (pin && Math.abs(pin[1]) <= 90 && Math.abs(pin[2]) <= 180) {
      return 'https://www.google.com/maps/search/?api=1&query=' + pin[1] + ',' + pin[2];
    }
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
      if (url.hostname === 'maps.app.goo.gl' && /^\/[\w-]+\/?$/.test(url.pathname)) return url.href;
      if (['google.com','www.google.com','maps.google.com'].includes(url.hostname)
          && (/^\/maps(?:\/|$)/.test(url.pathname) || (url.hostname === 'maps.google.com' && url.searchParams.has('q')))) return url.href;
    } catch {}
    return '';
  },
  deliveryDay(daysAhead) {
    // Luang Prabang uses UTC+7 year round.
    return new Date(Date.now() + (7 + daysAhead * 24) * 3600000).toISOString().slice(0,10);
  },
  validate(order) {
    const {count, customer, phone, village, address, location = '', delivery} = order;
    if (!Number.isInteger(count) || count < 1 || count > this.maxCount) return 'count';
    if (typeof customer !== 'string' || !customer.trim() || customer.length > 80) return 'customer';
    if (typeof phone !== 'string' || phone.length > 24 || !/^\+?[\d ()-]+$/.test(phone)
      || !/^\d{8,15}$/.test(phone.replace(/\D/g,''))) return 'phone';
    if (typeof village !== 'string' || village.trim().length < 2 || village.length > 100) return 'village';
    if (typeof address !== 'string' || address.trim().length < 5 || address.length > 400) return 'address';
    if (typeof location !== 'string' || location.length > 1500 || (location.trim() && !this.mapUrl(location))) return 'location';
    if (typeof delivery !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(delivery)
      || delivery < this.deliveryDay(1) || delivery > this.deliveryDay(30)
      || !Number.isFinite(Date.parse(delivery))
      || new Date(delivery).toISOString().slice(0,10) !== delivery) return 'delivery';
  }
};
if (typeof module !== 'undefined') module.exports = Melo;
