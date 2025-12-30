const { PrismaClient } = require("@prisma/client");

// Create ONE Prisma instance for the whole backend
const prisma = new PrismaClient();

module.exports = prisma;
