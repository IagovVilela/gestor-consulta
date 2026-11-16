const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();

async function main() {
  const c = await p.clinicas.findMany({
    select: { id: true, nome: true, slug: true, active: true },
  });
  console.log('CLINICAS', JSON.stringify(c, null, 2));

  const u = await p.users.findMany({
    select: {
      id: true,
      email: true,
      role: true,
      clinicaId: true,
      active: true,
      name: true,
    },
    take: 30,
  });
  console.log('USERS', JSON.stringify(u, null, 2));

  const pr = await p.profissionais.findMany({
    select: {
      id: true,
      nomeCompleto: true,
      clinicaId: true,
      especialidadeId: true,
      active: true,
      userId: true,
    },
  });
  console.log('PROFS', JSON.stringify(pr, null, 2));

  const esp = await p.especialidades.findMany({
    select: { id: true, nome: true, active: true },
    take: 30,
  });
  console.log('ESP', JSON.stringify(esp, null, 2));

  const pac = await p.pacientes.count();
  const cons = await p.consultas.count();
  console.log('COUNTS', { pacientes: pac, consultas: cons });
}

main()
  .catch(console.error)
  .finally(() => p.$disconnect());
