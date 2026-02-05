const { PrismaClient } = require("@prisma/client");
const p = new PrismaClient();

const keys = Object.keys(p)
  .filter(k => !k.startsWith("_") && !k.startsWith("$"))
  .sort();

console.log(keys);

p.$disconnect();
