import { INestApplication } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it, jest } from '@jest/globals';
import { io as connectSocket, Socket as ClientSocket } from 'socket.io-client';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { Rol } from '../usuarios/enums/rol.enum';
import { Medico } from '../medicos/entities/medico.entity';
import { Paciente } from '../pacientes/entities/paciente.entity';
import { RespuestaCitaDto } from './dto/respuesta-cita.dto';
import { CitasGateway } from './citas.gateway';
import { EstadoCita } from './entities/cita.entity';

const JWT_SECRET = 'test-secret-for-socket-gateway';

function receive(socket: ClientSocket, event: string): Promise<unknown> {
  return new Promise((resolve) => socket.once(event, resolve));
}

function waitForConnection(socket: ClientSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
}

describe('CitasGateway', () => {
  const patientUser = {
    id: 11,
    nombre: 'Paciente Demo',
    email: 'paciente@example.test',
    password: 'hash',
    rol: Rol.PACIENTE,
    activo: true,
  } as Usuario;
  const doctorUser = {
    id: 12,
    nombre: 'Médico Demo',
    email: 'medico@example.test',
    password: 'hash',
    rol: Rol.MEDICO,
    activo: true,
  } as Usuario;
  const strangerUser = {
    id: 13,
    nombre: 'Usuario Ajeno',
    email: 'ajeno@example.test',
    password: 'hash',
    rol: Rol.PACIENTE,
    activo: true,
  } as Usuario;
  const users = new Map<number, Usuario>([
    [patientUser.id, patientUser],
    [doctorUser.id, doctorUser],
    [strangerUser.id, strangerUser],
  ]);
  const patients = new Map<number, Paciente>([
    [patientUser.id, { id: 101 } as Paciente],
    [strangerUser.id, { id: 303 } as Paciente],
  ]);
  const doctors = new Map<number, Medico>([
    [doctorUser.id, { id: 202 } as Medico],
  ]);
  const usersRepository = {
    findOne: jest.fn(({ where }: { where: { id: number } }) =>
      Promise.resolve(users.get(where.id) ?? null),
    ),
  };
  const patientsRepository = {
    findOne: jest.fn(({ where }: { where: { usuario: { id: number } } }) =>
      Promise.resolve(patients.get(where.usuario.id) ?? null),
    ),
  };
  const doctorsRepository = {
    findOne: jest.fn(({ where }: { where: { usuario: { id: number } } }) =>
      Promise.resolve(doctors.get(where.usuario.id) ?? null),
    ),
  };
  let app: INestApplication;
  let gateway: CitasGateway;
  let tokenFor: (userId: number) => Promise<string>;
  let namespaceUrl: string;
  const clients: ClientSocket[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: JWT_SECRET })],
      providers: [
        CitasGateway,
        { provide: getRepositoryToken(Usuario), useValue: usersRepository },
        { provide: getRepositoryToken(Paciente), useValue: patientsRepository },
        { provide: getRepositoryToken(Medico), useValue: doctorsRepository },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useWebSocketAdapter(new IoAdapter(app));
    await app.listen(0);

    const address = app.getHttpServer().address();
    if (!address || typeof address === 'string') {
      throw new Error('No se pudo obtener el puerto local para la demo.');
    }

    namespaceUrl = `http://127.0.0.1:${address.port}/citas`;
    gateway = moduleRef.get(CitasGateway);
    const jwtService = moduleRef.get(JwtService);
    tokenFor = (userId) => jwtService.signAsync({ sub: userId });
  });

  afterAll(async () => {
    clients.forEach((client) => client.disconnect());
    await app.close();
  });

  function openSocket(token?: string): ClientSocket {
    const client = connectSocket(namespaceUrl, {
      auth: token ? { token } : {},
      reconnection: false,
      transports: ['websocket'],
    });
    clients.push(client);
    return client;
  }

  it('rejects connections without a valid JWT', async () => {
    const missingTokenSocket = openSocket();
    await expect(waitForConnection(missingTokenSocket)).rejects.toMatchObject({
      message: 'Unauthorized',
    });

    const invalidTokenSocket = openSocket('not-a-valid-token');
    await expect(waitForConnection(invalidTokenSocket)).rejects.toMatchObject({
      message: 'Unauthorized',
    });
  });

  it('notifies only the subscribed patient and assigned doctor', async () => {
    const [patientToken, doctorToken, strangerToken] = await Promise.all([
      tokenFor(patientUser.id),
      tokenFor(doctorUser.id),
      tokenFor(strangerUser.id),
    ]);
    const patientClient = openSocket(patientToken);
    const doctorClient = openSocket(doctorToken);
    const strangerClient = openSocket(strangerToken);
    await Promise.all([
      waitForConnection(patientClient),
      waitForConnection(doctorClient),
      waitForConnection(strangerClient),
    ]);

    const patientSubscribed = receive(patientClient, 'citas:subscribed');
    const doctorSubscribed = receive(doctorClient, 'citas:subscribed');
    const strangerRejected = receive(strangerClient, 'citas:error');
    patientClient.emit('citas:subscribe', { perfilId: 101 });
    doctorClient.emit('citas:subscribe', { perfilId: 202 });
    strangerClient.emit('citas:subscribe', { perfilId: 101 });

    await expect(patientSubscribed).resolves.toEqual({
      rol: Rol.PACIENTE,
      perfilId: 101,
    });
    await expect(doctorSubscribed).resolves.toEqual({
      rol: Rol.MEDICO,
      perfilId: 202,
    });
    await expect(strangerRejected).resolves.toMatchObject({
      mensaje: 'No puedes suscribirte a citas de otro perfil.',
    });

    const unsupportedTargetRejected = receive(
      strangerClient,
      'citas:error',
    );
    strangerClient.emit('citas:subscribe', { usuarioId: patientUser.id });
    await expect(unsupportedTargetRejected).resolves.toMatchObject({
      mensaje: 'No puedes suscribirte a citas de otro perfil.',
    });

    const strangerSubscribed = receive(strangerClient, 'citas:subscribed');
    strangerClient.emit('citas:subscribe', { perfilId: 303 });
    await expect(strangerSubscribed).resolves.toEqual({
      rol: Rol.PACIENTE,
      perfilId: 303,
    });

    const notification = {
      id: 55,
      fecha: '2027-03-10',
      hora: '14:30:00',
      estado: EstadoCita.PROGRAMADA,
      paciente: { id: 101, nombre: 'Paciente Demo' },
      medico: {
        id: 202,
        nombre: 'Médico Demo',
        especialidad: 'Cardiología',
      },
    } satisfies RespuestaCitaDto;
    const patientUpdate = receive(patientClient, 'citas:actualizada');
    const doctorUpdate = receive(doctorClient, 'citas:actualizada');
    const strangerUpdates: unknown[] = [];
    strangerClient.on('citas:actualizada', (data: unknown) =>
      strangerUpdates.push(data),
    );

    gateway.notificarCambio(notification);

    const expectedUpdate = {
      id: notification.id,
      fecha: notification.fecha,
      hora: notification.hora,
      estado: notification.estado,
    };
    await expect(patientUpdate).resolves.toEqual(expectedUpdate);
    await expect(doctorUpdate).resolves.toEqual(expectedUpdate);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(strangerUpdates).toEqual([]);
  });
});
