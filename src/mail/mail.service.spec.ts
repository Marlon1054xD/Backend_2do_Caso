import { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { MailService, DatosCitaCorreo } from './mail.service';

describe('MailService', () => {
  const datos: DatosCitaCorreo = {
    citaId: 18,
    pacienteNombre: 'Paciente Prueba',
    pacienteEmail: 'paciente@example.test',
    medicoNombre: 'Medico Prueba',
    especialidad: 'Cardiología',
    fecha: '2027-03-10',
    hora: '14:30:00',
  };

  let sendMail: jest.Mock;
  let service: MailService;

  beforeEach(() => {
    const config = {
      get: jest.fn((key: string) => {
        const values: Record<string, string> = {
          SMTP_HOST: 'smtp.example.test',
          SMTP_PORT: '587',
          SMTP_SECURE: 'false',
          SMTP_USER: 'usuario',
          SMTP_PASS: 'secreto',
          SMTP_FROM: 'MediControl <no-reply@example.test>',
        };
        return values[key];
      }),
    } as unknown as ConfigService;

    service = new MailService(config);
    sendMail = jest.fn().mockResolvedValue({ messageId: 'prueba-1' });
    (
      service as unknown as { transporter: { sendMail: typeof sendMail } }
    ).transporter.sendMail = sendMail;
  });

  it('envía confirmación HTML después de una reserva', async () => {
    await service.enviarConfirmacionReserva(datos);

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: datos.pacienteEmail,
        subject: 'Reserva de cita confirmada',
        html: expect.stringContaining('Reserva confirmada'),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.medicoNombre),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.especialidad),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.fecha),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.hora),
      }),
    );
  });

  it('envía cancelación HTML al paciente con los datos de la cita', async () => {
    await service.enviarCancelacionCita(datos);

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: datos.pacienteEmail,
        subject: 'Cancelación de cita confirmada',
        html: expect.stringContaining('Cita cancelada'),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.medicoNombre),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.especialidad),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.fecha),
      }),
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        html: expect.stringContaining(datos.hora),
      }),
    );
  });

  it('omite destinatarios inválidos', async () => {
    await service.enviarConfirmacionReserva({
      ...datos,
      citaId: 19,
      pacienteEmail: 'correo-invalido',
    });

    expect(sendMail).not.toHaveBeenCalled();
  });

  it('omite correos duplicados para el mismo evento', async () => {
    await service.enviarCancelacionCita(datos);
    await service.enviarCancelacionCita(datos);

    expect(sendMail).toHaveBeenCalledTimes(1);
  });

  it('aísla errores SMTP sin lanzar la excepción', async () => {
    sendMail.mockRejectedValue(new Error('SMTP no disponible'));

    await expect(
      service.enviarCancelacionCita({ ...datos, citaId: 20 }),
    ).resolves.toBeUndefined();
  });
});
