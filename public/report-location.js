'use strict';

function validPoint(lat, lng) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 &&
         Number.isFinite(lng) && Math.abs(lng) <= 180;
}

function withinReportRadius(fix, lat, lng, radius) {
  if (!fix || !validPoint(fix.lat, fix.lng) || !validPoint(lat, lng)) return false;
  const rad = Math.PI / 180;
  const h = Math.sin((lat - fix.lat) * rad / 2) ** 2 +
    Math.cos(fix.lat * rad) * Math.cos(lat * rad) * Math.sin((lng - fix.lng) * rad / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h))) <= radius;
}

const ReportLocation = { validPoint, withinReportRadius };
if (typeof module !== 'undefined') module.exports = ReportLocation;
