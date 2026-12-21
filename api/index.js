// Entrada da função na Vercel. O build do server roda antes (vercel.json).
module.exports = require('../server/dist/serverless').default;
