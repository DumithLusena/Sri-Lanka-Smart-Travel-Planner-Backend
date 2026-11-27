'use strict';

function toIso(mysqlDateTime) {
  if (!mysqlDateTime) return null;
  return `${String(mysqlDateTime).replace(' ', 'T')}Z`;
}

module.exports = { toIso};
