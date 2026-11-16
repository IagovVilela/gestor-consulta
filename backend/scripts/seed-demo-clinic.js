/**
 * Alimenta a "Clinica Portal Teste" com dados ricos para apresentação.
 * Uso: node scripts/seed-demo-clinic.js
 */
const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();
const CLINICA_ID = '25208573-7408-4cfd-aa58-f4acf63b5625';

function id() {
  return crypto.randomUUID();
}

function atHour(base, hour, minute = 0) {
  const d = new Date(base);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function daysFromToday(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

async function upsertEspecialidade(nome, descricao) {
  const existing = await prisma.especialidades.findFirst({ where: { nome } });
  if (existing) return existing;
  return prisma.especialidades.create({
    data: {
      id: id(),
      nome,
      descricao,
      active: true,
      updatedAt: new Date(),
    },
  });
}

async function ensureUserProfissional({
  email,
  name,
  password,
  crm,
  especialidadeId,
  telefone,
}) {
  const hash = await bcrypt.hash(password, 10);
  let user = await prisma.users.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.users.create({
      data: {
        id: id(),
        email,
        password: hash,
        name,
        role: 'MEDICO',
        clinicaId: CLINICA_ID,
        active: true,
        updatedAt: new Date(),
      },
    });
  } else {
    user = await prisma.users.update({
      where: { id: user.id },
      data: {
        name,
        clinicaId: CLINICA_ID,
        active: true,
        updatedAt: new Date(),
      },
    });
  }

  let prof = await prisma.profissionais.findUnique({ where: { userId: user.id } });
  if (!prof) {
    prof = await prisma.profissionais.create({
      data: {
        id: id(),
        userId: user.id,
        nomeCompleto: name,
        crm,
        telefone,
        clinicaId: CLINICA_ID,
        especialidadeId,
        active: true,
        updatedAt: new Date(),
      },
    });
  } else {
    prof = await prisma.profissionais.update({
      where: { id: prof.id },
      data: {
        nomeCompleto: name,
        crm,
        telefone,
        clinicaId: CLINICA_ID,
        especialidadeId,
        active: true,
        updatedAt: new Date(),
      },
    });
  }
  return prof;
}

async function ensureSecretaria() {
  const email = 'recepcao@portal-teste.com';
  const hash = await bcrypt.hash('demo1234', 10);
  let user = await prisma.users.findUnique({ where: { email } });
  if (!user) {
    user = await prisma.users.create({
      data: {
        id: id(),
        email,
        password: hash,
        name: 'Ana Recepção',
        role: 'SECRETARIA',
        clinicaId: CLINICA_ID,
        active: true,
        updatedAt: new Date(),
      },
    });
  }
  return user;
}

async function ensurePaciente(data) {
  const existing = await prisma.pacientes.findFirst({
    where: { cpf: data.cpf },
  });
  if (existing) {
    return prisma.pacientes.update({
      where: { id: existing.id },
      data: {
        ...data,
        clinicaId: CLINICA_ID,
        active: true,
        updatedAt: new Date(),
      },
    });
  }
  return prisma.pacientes.create({
    data: {
      id: id(),
      ...data,
      clinicaId: CLINICA_ID,
      active: true,
      updatedAt: new Date(),
    },
  });
}

async function ensureAppointmentTypes() {
  const types = [
    { code: 'CONSULTA', name: 'Consulta', durationMin: 30, color: '#3B82F6' },
    { code: 'RETORNO', name: 'Retorno', durationMin: 20, color: '#10B981' },
    { code: 'PROCEDIMENTO', name: 'Procedimento', durationMin: 45, color: '#8B5CF6' },
    { code: 'EXAME', name: 'Exame', durationMin: 30, color: '#F59E0B' },
    { code: 'TELECONSULTA', name: 'Teleconsulta', durationMin: 30, color: '#06B6D4' },
    { code: 'ENCAIXE', name: 'Encaixe', durationMin: 15, color: '#EF4444' },
  ];
  const map = {};
  for (const t of types) {
    const row = await prisma.appointment_types.upsert({
      where: { clinicaId_code: { clinicaId: CLINICA_ID, code: t.code } },
      create: {
        id: id(),
        clinicaId: CLINICA_ID,
        ...t,
        active: true,
        updatedAt: new Date(),
      },
      update: { name: t.name, durationMin: t.durationMin, color: t.color, active: true },
    });
    map[t.code] = row;
  }
  return map;
}

async function ensureResources() {
  const names = [
    { name: 'Sala 1 — Consultório', type: 'SALA' },
    { name: 'Sala 2 — Procedimentos', type: 'SALA' },
    { name: 'ECG Portátil', type: 'EQUIPAMENTO' },
  ];
  const out = [];
  for (const r of names) {
    const existing = await prisma.resources.findFirst({
      where: { clinicaId: CLINICA_ID, name: r.name },
    });
    if (existing) {
      out.push(existing);
      continue;
    }
    out.push(
      await prisma.resources.create({
        data: {
          id: id(),
          clinicaId: CLINICA_ID,
          name: r.name,
          type: r.type,
          active: true,
          updatedAt: new Date(),
        },
      }),
    );
  }
  return out;
}

async function ensureExpediente() {
  for (let dia = 1; dia <= 5; dia++) {
    const existing = await prisma.clinica_expedientes.findFirst({
      where: { clinicaId: CLINICA_ID, diaSemana: dia, horaInicio: '08:00' },
    });
    if (!existing) {
      await prisma.clinica_expedientes.create({
        data: {
          id: id(),
          clinicaId: CLINICA_ID,
          diaSemana: dia,
          horaInicio: '08:00',
          horaFim: '18:00',
          duracaoConsulta: 30,
          active: true,
          updatedAt: new Date(),
        },
      });
    }
  }
}

async function clearDemoConsultas() {
  // Remove consultas da clínica na janela demo para poder recriar limpo
  const from = daysFromToday(-14);
  const to = daysFromToday(21);
  await prisma.consultas.deleteMany({
    where: {
      clinicaId: CLINICA_ID,
      dataHora: { gte: from, lte: to },
    },
  });
}

async function main() {
  console.log('🏥 Alimentando clínica de demonstração...');

  const clinica = await prisma.clinicas.update({
    where: { id: CLINICA_ID },
    data: {
      nome: 'Clínica Portal Teste',
      endereco: 'Av. Brasil, 1250 — Centro, Belo Horizonte/MG',
      telefone: '3133334455',
      email: 'contato@portal-teste.com.br',
      corPrimaria: '#0F766E',
      corSecundaria: '#134E4A',
      slug: 'clinica-portal-teste-174075',
      statusPlataforma: 'ATIVA',
      active: true,
      updatedAt: new Date(),
    },
  });
  console.log('✓ Clínica:', clinica.nome);

  await ensureExpediente();
  console.log('✓ Expediente seg–sex 08h–18h');

  const cardio = await upsertEspecialidade('Cardiologia', 'Coração e circulação');
  const dermato = await upsertEspecialidade('Dermatologia', 'Pele e anexos');
  const pediatria = await upsertEspecialidade('Pediatria', 'Crianças e adolescentes');
  const clinicaGeral =
    (await prisma.especialidades.findFirst({
      where: { id: 'e820df82-8562-47ae-86db-9e8dee59b573' },
    })) || (await upsertEspecialidade('Clínica Geral', 'Atenção primária'));

  const profGeral = await ensureUserProfissional({
    email: 'medico.portal@teste.com',
    name: 'Dra. Marina Portal',
    password: 'demo1234',
    crm: 'MG123456',
    especialidadeId: clinicaGeral.id,
    telefone: '31998887766',
  });

  const profCardio = await ensureUserProfissional({
    email: 'cardio@portal-teste.com',
    name: 'Dr. Rafael Cardoso',
    password: 'demo1234',
    crm: 'MG654321',
    especialidadeId: cardio.id,
    telefone: '31997766554',
  });

  const profDermato = await ensureUserProfissional({
    email: 'dermato@portal-teste.com',
    name: 'Dra. Camila Souza',
    password: 'demo1234',
    crm: 'MG112233',
    especialidadeId: dermato.id,
    telefone: '31996655443',
  });

  const profPed = await ensureUserProfissional({
    email: 'pediatria@portal-teste.com',
    name: 'Dr. Lucas Mendes',
    password: 'demo1234',
    crm: 'MG998877',
    especialidadeId: pediatria.id,
    telefone: '31995544332',
  });

  await ensureSecretaria();
  console.log('✓ Profissionais + recepção (senha: demo1234)');

  // Link gerente as clinic owner if useful
  await prisma.clinicas.update({
    where: { id: CLINICA_ID },
    data: {
      ownerId: (
        await prisma.users.findUnique({
          where: { email: 'gerente.portal@teste.com' },
        })
      )?.id,
    },
  });

  const types = await ensureAppointmentTypes();
  const rooms = await ensureResources();
  console.log('✓ Tipos de agenda e recursos');

  const pacientesData = [
    { nome: 'Ana Beatriz Oliveira', cpf: '52998224725', telefone: '31991234567', email: 'ana.oliveira@email.com', dataNascimento: new Date('1988-03-12') },
    { nome: 'Bruno Henrique Costa', cpf: '39053344705', telefone: '31992345678', email: 'bruno.costa@email.com', dataNascimento: new Date('1975-07-22') },
    { nome: 'Carla Fernanda Lima', cpf: '15350946056', telefone: '31993456789', email: 'carla.lima@email.com', dataNascimento: new Date('1992-11-05') },
    { nome: 'Diego Santos Rocha', cpf: '88641577953', telefone: '31994567890', email: 'diego.rocha@email.com', dataNascimento: new Date('1984-01-30') },
    { nome: 'Elena Martins Pereira', cpf: '23100299000', telefone: '31995678901', email: 'elena.pereira@email.com', dataNascimento: new Date('1999-09-18') },
    { nome: 'Felipe Augusto Nunes', cpf: '07453788860', telefone: '31996789012', email: 'felipe.nunes@email.com', dataNascimento: new Date('1968-05-09') },
    { nome: 'Gabriela Torres Silva', cpf: '64573821091', telefone: '31997890123', email: 'gabriela.silva@email.com', dataNascimento: new Date('1995-12-01') },
    { nome: 'Henrique Almeida Dias', cpf: '81234567009', telefone: '31998901234', email: 'henrique.dias@email.com', dataNascimento: new Date('1981-04-14') },
    { nome: 'Isabela Cristina Ramos', cpf: '45678901234', telefone: '31990012345', email: 'isabela.ramos@email.com', dataNascimento: new Date('2001-08-27') },
    { nome: 'João Pedro Barbosa', cpf: '12345678909', telefone: '31991112233', email: 'joao.barbosa@email.com', dataNascimento: new Date('1970-02-03') },
    { nome: 'Larissa Melo Andrade', cpf: '98765432100', telefone: '31992223344', email: 'larissa.andrade@email.com', dataNascimento: new Date('1993-06-16') },
    { nome: 'Marcos Vinícius Freitas', cpf: '11144477735', telefone: '31993334455', email: 'marcos.freitas@email.com', dataNascimento: new Date('1986-10-21') },
    { nome: 'Natália Souza Ribeiro', cpf: '22255588846', telefone: '31994445566', email: 'natalia.ribeiro@email.com', dataNascimento: new Date('1990-03-08') },
    { nome: 'Otávio Correia Pinto', cpf: '33366699957', telefone: '31995556677', email: 'otavio.pinto@email.com', dataNascimento: new Date('1959-12-25') },
    { nome: 'Paula Regina Campos', cpf: '44477700068', telefone: '31996667788', email: 'paula.campos@email.com', dataNascimento: new Date('1978-07-11') },
    { nome: 'Rafael Esteves Gomes', cpf: '55588811179', telefone: '31997778899', email: 'rafael.gomes@email.com', dataNascimento: new Date('1989-01-19') },
    { nome: 'Sofia Azevedo Lopes', cpf: '66699922280', telefone: '31998889900', email: 'sofia.lopes@email.com', dataNascimento: new Date('2015-04-02') },
    { nome: 'Thiago Moreira Castro', cpf: '77700033391', telefone: '31999990011', email: 'thiago.castro@email.com', dataNascimento: new Date('1997-09-29') },
  ];

  const pacientes = [];
  for (const p of pacientesData) {
    pacientes.push(await ensurePaciente(p));
  }
  console.log(`✓ ${pacientes.length} pacientes`);

  // Clinical extras for a few patients
  for (const [i, p] of pacientes.slice(0, 5).entries()) {
    const allergyExists = await prisma.allergies.findFirst({
      where: { clinicaId: CLINICA_ID, pacienteId: p.id, substance: 'Dipirona' },
    });
    if (!allergyExists && i % 2 === 0) {
      await prisma.allergies.create({
        data: {
          id: id(),
          clinicaId: CLINICA_ID,
          pacienteId: p.id,
          substance: i === 0 ? 'Dipirona' : 'Penicilina',
          reaction: 'Urticária',
          severity: 'MODERADA',
          updatedAt: new Date(),
        },
      });
    }
    await prisma.medications_active.create({
      data: {
        id: id(),
        clinicaId: CLINICA_ID,
        pacienteId: p.id,
        name: i % 2 === 0 ? 'Losartana 50mg' : 'Metformina 850mg',
        dose: '1 cp',
        frequency: '1x ao dia',
        startedAt: daysFromToday(-90),
        updatedAt: new Date(),
      },
    }).catch(() => undefined);

    await prisma.vital_signs.create({
      data: {
        id: id(),
        clinicaId: CLINICA_ID,
        pacienteId: p.id,
        paSistolica: 120 + i * 3,
        paDiastolica: 80 + i,
        fc: 72 + i * 2,
        temperatura: 36.5,
        pesoKg: 65 + i * 4,
        alturaCm: 165 + i,
      },
    });
  }
  console.log('✓ Alergias, medicações e vitais de amostra');

  await clearDemoConsultas();

  const today = daysFromToday(0);
  const tomorrow = daysFromToday(1);
  const yesterday = daysFromToday(-1);
  const nextWeek = daysFromToday(3);

  const now = new Date();
  const hour = Math.max(8, Math.min(16, now.getHours()));

  /** @type {Array<any>} */
  const agendaPlan = [
    // Ontem — histórico / relatórios
    { day: yesterday, h: 9, m: 0, pac: 0, prof: profGeral, status: 'ATENDIDA', valor: 180, tipo: 'CONSULTA', pay: 'PIX' },
    { day: yesterday, h: 10, m: 0, pac: 1, prof: profCardio, status: 'ATENDIDA', valor: 250, tipo: 'CONSULTA', pay: 'CREDITO' },
    { day: yesterday, h: 11, m: 0, pac: 2, prof: profDermato, status: 'FALTA', valor: 200, tipo: 'CONSULTA' },
    { day: yesterday, h: 14, m: 0, pac: 3, prof: profGeral, status: 'ATENDIDA', valor: 0, tipo: 'RETORNO', convenio: 'Unimed' },
    { day: yesterday, h: 15, m: 0, pac: 4, prof: profPed, status: 'ATENDIDA', valor: 220, tipo: 'CONSULTA', pay: 'DINHEIRO' },

    // Hoje — recepção viva
    { day: today, h: 8, m: 0, pac: 5, prof: profGeral, status: 'ATENDIDA', valor: 180, tipo: 'CONSULTA', pay: 'PIX', room: 0 },
    { day: today, h: 8, m: 30, pac: 6, prof: profCardio, status: 'EM_ATENDIMENTO', valor: 250, tipo: 'CONSULTA', room: 0, started: true },
    { day: today, h: 9, m: 0, pac: 7, prof: profDermato, status: 'EM_ESPERA', valor: 200, tipo: 'CONSULTA', checkin: true, waiting: true },
    { day: today, h: 9, m: 30, pac: 8, prof: profGeral, status: 'CHEGOU', valor: 180, tipo: 'CONSULTA', checkin: true },
    { day: today, h: 10, m: 0, pac: 9, prof: profPed, status: 'CONFIRMADA', valor: 220, tipo: 'CONSULTA', confirmed: true },
    { day: today, h: 10, m: 30, pac: 10, prof: profCardio, status: 'CONFIRMADA', valor: 250, tipo: 'RETORNO', confirmed: true },
    { day: today, h: 11, m: 0, pac: 11, prof: profGeral, status: 'AGENDADA', valor: 180, tipo: 'CONSULTA' },
    { day: today, h: 14, m: 0, pac: 12, prof: profDermato, status: 'AGENDADA', valor: 200, tipo: 'PROCEDIMENTO', room: 1 },
    { day: today, h: 15, m: 0, pac: 13, prof: profGeral, status: 'AGENDADA', valor: 180, tipo: 'TELECONSULTA', tele: true },
    { day: today, h: Math.min(hour + 1, 17), m: 0, pac: 14, prof: profCardio, status: 'AGENDADA', valor: 250, tipo: 'ENCAIXE', encaixe: true },

    // Amanhã
    { day: tomorrow, h: 9, m: 0, pac: 15, prof: profGeral, status: 'CONFIRMADA', valor: 180, tipo: 'CONSULTA', confirmed: true },
    { day: tomorrow, h: 10, m: 0, pac: 16, prof: profPed, status: 'AGENDADA', valor: 220, tipo: 'CONSULTA' },
    { day: tomorrow, h: 11, m: 0, pac: 0, prof: profCardio, status: 'AGENDADA', valor: 250, tipo: 'CONSULTA' },
    { day: tomorrow, h: 14, m: 30, pac: 1, prof: profDermato, status: 'AGENDADA', valor: 200, tipo: 'EXAME' },

    // Próximos dias
    { day: nextWeek, h: 9, m: 0, pac: 2, prof: profGeral, status: 'AGENDADA', valor: 180, tipo: 'CONSULTA' },
    { day: nextWeek, h: 10, m: 30, pac: 3, prof: profCardio, status: 'AGENDADA', valor: 250, tipo: 'CONSULTA' },
    { day: nextWeek, h: 15, m: 0, pac: 4, prof: profPed, status: 'AGENDADA', valor: 220, tipo: 'CONSULTA' },
  ];

  let created = 0;
  for (const item of agendaPlan) {
    const dataHora = atHour(item.day, item.h, item.m);
    const nowTs = new Date();
    await prisma.consultas.create({
      data: {
        id: id(),
        pacienteId: pacientes[item.pac].id,
        profissionalId: item.prof.id,
        clinicaId: CLINICA_ID,
        dataHora,
        status: item.status,
        observacoes: item.encaixe
          ? 'Encaixe solicitado pela recepção'
          : item.tele
            ? 'Teleconsulta — link enviado ao paciente'
            : 'Paciente demo para apresentação',
        valor: item.valor,
        porConvenio: !!item.convenio,
        nomeConvenio: item.convenio || null,
        formaPagamento: item.pay || null,
        appointmentTypeId: types[item.tipo]?.id,
        resourceId: item.room != null ? rooms[item.room]?.id : null,
        durationMin: types[item.tipo]?.durationMin || 30,
        encaixe: !!item.encaixe,
        teleconsulta: !!item.tele,
        confirmedAt: item.confirmed || ['CONFIRMADA', 'CHEGOU', 'EM_ESPERA', 'EM_ATENDIMENTO', 'ATENDIDA'].includes(item.status)
          ? nowTs
          : null,
        checkInAt: item.checkin || ['CHEGOU', 'EM_ESPERA', 'EM_ATENDIMENTO'].includes(item.status)
          ? nowTs
          : null,
        waitingAt: item.waiting || item.status === 'EM_ESPERA' ? nowTs : null,
        startedAt: item.started || item.status === 'EM_ATENDIMENTO' ? nowTs : null,
        finishedAt: item.status === 'ATENDIDA' ? nowTs : null,
        noShowAt: item.status === 'FALTA' ? nowTs : null,
        updatedAt: nowTs,
      },
    });
    created++;
  }
  console.log(`✓ ${created} consultas na agenda (ontem/hoje/amanhã/próximos)`);

  // Waitlist
  await prisma.waitlist_entries.deleteMany({ where: { clinicaId: CLINICA_ID } });
  await prisma.waitlist_entries.createMany({
    data: [
      {
        id: id(),
        clinicaId: CLINICA_ID,
        pacienteId: pacientes[17].id,
        profissionalId: profCardio.id,
        notes: 'Prefere manhã — retorno de Holter',
        priority: 2,
        status: 'WAITING',
        updatedAt: new Date(),
      },
      {
        id: id(),
        clinicaId: CLINICA_ID,
        pacienteId: pacientes[16].id,
        profissionalId: profPed.id,
        notes: 'Qualquer horário esta semana',
        priority: 1,
        status: 'WAITING',
        updatedAt: new Date(),
      },
      {
        id: id(),
        clinicaId: CLINICA_ID,
        pacienteId: pacientes[15].id,
        notes: 'Encaixe com Dra. Marina',
        priority: 3,
        status: 'WAITING',
        updatedAt: new Date(),
      },
    ],
  });
  console.log('✓ Lista de espera (3 pacientes)');

  // Feature flags úteis para demo
  await prisma.feature_flags.findMany().then(async (flags) => {
    if (!flags.length) return;
    for (const code of ['messaging', 'waitlist', 'onboarding_wizard', 'import_pacientes', 'audit_log']) {
      const flag = flags.find((f) => f.code === code);
      if (!flag) continue;
      const existing = await prisma.clinica_feature_flags.findUnique({
        where: {
          clinicaId_flagId: { clinicaId: CLINICA_ID, flagId: flag.id },
        },
      });
      if (existing) {
        await prisma.clinica_feature_flags.update({
          where: { id: existing.id },
          data: { enabled: true, updatedAt: new Date() },
        });
      } else {
        await prisma.clinica_feature_flags.create({
          data: {
            id: id(),
            clinicaId: CLINICA_ID,
            flagId: flag.id,
            enabled: true,
            updatedAt: new Date(),
          },
        });
      }
    }
  });
  console.log('✓ Feature flags de demo ligadas');

  // Stock + tasks for Ops page
  const luvas = await prisma.stock_items.findFirst({
    where: { clinicaId: CLINICA_ID, name: 'Luvas procedimento M' },
  });
  if (!luvas) {
    const item = await prisma.stock_items.create({
      data: {
        id: id(),
        clinicaId: CLINICA_ID,
        name: 'Luvas procedimento M',
        sku: 'LUV-M',
        unit: 'CX',
        quantity: 12,
        minQuantity: 5,
        updatedAt: new Date(),
      },
    });
    await prisma.stock_items.create({
      data: {
        id: id(),
        clinicaId: CLINICA_ID,
        name: 'Álcool 70%',
        sku: 'ALC-70',
        unit: 'UN',
        quantity: 8,
        minQuantity: 3,
        updatedAt: new Date(),
      },
    });
    await prisma.stock_movements.create({
      data: {
        id: id(),
        clinicaId: CLINICA_ID,
        itemId: item.id,
        delta: 12,
        reason: 'Entrada inicial demo',
      },
    });
  }

  await prisma.internal_tasks.create({
    data: {
      id: id(),
      clinicaId: CLINICA_ID,
      title: 'Confirmar agenda de amanhã',
      description: 'Ligar para pacientes CONFIRMADA pendentes',
      status: 'OPEN',
      dueAt: tomorrow,
      updatedAt: new Date(),
    },
  }).catch(() => undefined);

  await prisma.metric_snapshots.createMany({
    data: [
      { id: id(), clinicaId: CLINICA_ID, metric: 'consultas_dia', value: 10, period: today.toISOString().slice(0, 10) },
      { id: id(), clinicaId: CLINICA_ID, metric: 'atendidas_dia', value: 4, period: today.toISOString().slice(0, 10) },
      { id: id(), clinicaId: CLINICA_ID, metric: 'faltas_dia', value: 1, period: today.toISOString().slice(0, 10) },
      { id: id(), clinicaId: CLINICA_ID, metric: 'pacientes_ativos', value: pacientes.length, period: today.toISOString().slice(0, 10) },
    ],
  });

  console.log('\n✅ Demo pronta!');
  console.log('Clínica: Clínica Portal Teste');
  console.log('Portal: /c/clinica-portal-teste-174075');
  console.log('Logins extras (senha demo1234):');
  console.log('  medico.portal@teste.com  — Clínica Geral');
  console.log('  cardio@portal-teste.com');
  console.log('  dermato@portal-teste.com');
  console.log('  pediatria@portal-teste.com');
  console.log('  recepcao@portal-teste.com — Secretária');
  console.log('\nPara apresentar: selecione a clínica no topo → Agenda (Recepção) / Pacientes / Relatórios / Operações');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
