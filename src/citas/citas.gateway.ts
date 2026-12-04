import { Logger, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsResponse,
} from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { Server, Socket } from 'socket.io';
import { UsuarioAutenticado } from '../auth/interfaces/usuario-autenticado.interface';
import { Medico } from '../medicos/entities/medico.entity';
import { Paciente } from '../pacientes/entities/paciente.entity';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { Rol } from '../usuarios/enums/rol.enum';
import { allowsCorsOrigin, parseCorsAllowedOrigins } from '../cors';
import { RespuestaCitaDto } from './dto/respuesta-cita.dto';

function allowsConfiguredOrigin(origin: string | undefined): boolean {
  return allowsCorsOrigin(
    origin,
    parseCorsAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS),
  );
}

interface JwtPayload {
  sub: number;
}

interface SocketAutenticado extends Socket {
  data: Socket['data'] & { usuario: UsuarioAutenticado };
}

interface ResultadoSuscripcion {
  rol: Rol;
  perfilId: number;
}

interface ErrorSuscripcion {
  mensaje: string;
}

@WebSocketGateway({
  namespace: '/citas',
  cors: {
    origin: (origin, callback) =>
      callback(null, allowsConfiguredOrigin(origin)),
  },
  allowRequest: (request, callback) =>
    callback(null, allowsConfiguredOrigin(request.headers.origin)),
})
export class CitasGateway implements OnGatewayInit {
  private readonly logger = new Logger(CitasGateway.name);

  @WebSocketServer()
  private server: Server;

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(Usuario)
    private readonly usuariosRepository: Repository<Usuario>,
    @InjectRepository(Paciente)
    private readonly pacientesRepository: Repository<Paciente>,
    @InjectRepository(Medico)
    private readonly medicosRepository: Repository<Medico>,
  ) {}

  afterInit(server: Server): void {
    server.use((client, next) => {
      void this.authenticate(client)
        .then(() => next())
        .catch((error: unknown) => {
          if (error instanceof UnauthorizedException) {
            next(new Error('Unauthorized'));
            return;
          }

          this.logger.error(
            'No se pudo validar la conexión Socket.IO.',
            error instanceof Error ? error.stack : undefined,
          );
          next(new Error('Authentication failed'));
        });
    });
  }

  @SubscribeMessage('citas:subscribe')
  async subscribe(
    @MessageBody() solicitud: unknown,
    @ConnectedSocket() client: SocketAutenticado,
  ): Promise<WsResponse<ResultadoSuscripcion | ErrorSuscripcion>> {
    const perfilSolicitado = this.getRequestedProfileId(solicitud);
    if (perfilSolicitado === null) {
      return this.subscriptionError();
    }

    const usuario = client.data.usuario;
    if (usuario.rol === Rol.PACIENTE) {
      const paciente = await this.pacientesRepository.findOne({
        where: { usuario: { id: usuario.id } },
      });
      if (!paciente || this.isForeignProfile(perfilSolicitado, paciente.id)) {
        return this.subscriptionError();
      }

      await client.join(this.patientRoom(paciente.id));
      return {
        event: 'citas:subscribed',
        data: { rol: usuario.rol, perfilId: paciente.id },
      };
    }

    if (usuario.rol === Rol.MEDICO) {
      const medico = await this.medicosRepository.findOne({
        where: { usuario: { id: usuario.id } },
      });
      if (!medico || this.isForeignProfile(perfilSolicitado, medico.id)) {
        return this.subscriptionError();
      }

      await client.join(this.doctorRoom(medico.id));
      return {
        event: 'citas:subscribed',
        data: { rol: usuario.rol, perfilId: medico.id },
      };
    }

    return this.subscriptionError();
  }

  notificarCambio(cita: RespuestaCitaDto): void {
    const notificacion = {
      id: cita.id,
      fecha: cita.fecha,
      hora: cita.hora,
      estado: cita.estado,
    };

    this.server
      .to(this.patientRoom(cita.paciente.id))
      .to(this.doctorRoom(cita.medico.id))
      .emit('citas:actualizada', notificacion);
  }

  private async authenticate(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      throw new UnauthorizedException();
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException();
    }

    if (!Number.isSafeInteger(payload.sub) || payload.sub < 1) {
      throw new UnauthorizedException();
    }

    const usuario = await this.usuariosRepository.findOne({
      where: { id: payload.sub },
    });
    if (!usuario || !usuario.activo) {
      throw new UnauthorizedException();
    }

    (client as SocketAutenticado).data.usuario = {
      id: usuario.id,
      rol: usuario.rol,
    };
  }

  private extractToken(client: Socket): string | undefined {
    const authToken = client.handshake.auth?.token;
    if (typeof authToken === 'string' && authToken.trim()) {
      return authToken;
    }

    const authorization = client.handshake.headers.authorization;
    if (typeof authorization !== 'string') {
      return undefined;
    }

    const match = /^Bearer\s+(.+)$/i.exec(authorization);
    return match?.[1];
  }

  private getRequestedProfileId(solicitud: unknown): number | undefined | null {
    if (solicitud === undefined || solicitud === null) {
      return undefined;
    }
    if (typeof solicitud !== 'object' || Array.isArray(solicitud)) {
      return null;
    }

    const request = solicitud as Record<string, unknown>;
    if (Object.keys(request).some((key) => key !== 'perfilId')) {
      return null;
    }

    const perfilId = request.perfilId;
    if (perfilId === undefined) {
      return undefined;
    }
    if (
      typeof perfilId !== 'number' ||
      !Number.isSafeInteger(perfilId) ||
      perfilId < 1
    ) {
      return null;
    }
    return perfilId;
  }

  private isForeignProfile(
    perfilSolicitado: number | undefined,
    perfilPropio: number,
  ): boolean {
    return perfilSolicitado !== undefined && perfilSolicitado !== perfilPropio;
  }

  private subscriptionError(): WsResponse<ErrorSuscripcion> {
    return {
      event: 'citas:error',
      data: { mensaje: 'No puedes suscribirte a citas de otro perfil.' },
    };
  }

  private patientRoom(perfilId: number): string {
    return `citas:paciente:${perfilId}`;
  }

  private doctorRoom(perfilId: number): string {
    return `citas:medico:${perfilId}`;
  }
}
