import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Medico } from '../medicos/entities/medico.entity';
import { Paciente } from '../pacientes/entities/paciente.entity';
import { MailModule } from '../mail/mail.module';
import { Usuario } from '../usuarios/entities/usuario.entity';
import { CitasController } from './citas.controller';
import { CitasGateway } from './citas.gateway';
import { CitasService } from './citas.service';
import { Cita } from './entities/cita.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Cita, Medico, Paciente, Usuario]),
    AuthModule,
    MailModule,
  ],
  controllers: [CitasController],
  providers: [CitasService, CitasGateway],
})
export class CitasModule {}
