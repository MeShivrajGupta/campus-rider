'use strict';

function getPagination(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  return {
    page,
    limit,
    skip: (page - 1) * limit
  };
}

function paginationMeta(page, limit, total) {
  return {
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit)
  };
}

module.exports = { getPagination, paginationMeta };
