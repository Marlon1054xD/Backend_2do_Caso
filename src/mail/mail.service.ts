import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { SentMessageInfo, Transporter } from 'nodemailer';

export interface DatosCitaCorreo {
  citaId: number;
  pacienteNombre: string;
  pacienteEmail: string;
  medicoNombre: string;
  especialidad: string;
  fecha: string;
  hora: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly enviados = new Set<string>();

  constructor(private readonly config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: this.config.get<string>('SMTP_HOST'),
      port: Number(this.config.get<string>('SMTP_PORT') ?? 587),
      secure: this.config.get<string>('SMTP_SECURE') === 'true',
      auth:
        this.config.get<string>('SMTP_USER') &&
        this.config.get<string>('SMTP_PASS')
          ? {
              user: this.config.get<string>('SMTP_USER'),
              pass: this.config.get<string>('SMTP_PASS'),
            }
          : undefined,
    });
  }

  async enviarConfirmacionReserva(datos: DatosCitaCorreo): Promise<void> {
    const clave = `reserva:${datos.citaId}:${datos.pacienteEmail.trim().toLowerCase()}`;
    await this.enviarUnaVez(
      clave,
      datos,
      'Reserva de cita confirmada',
      this.confirmacionHtml(datos),
    );
  }

  async enviarCancelacionCita(datos: DatosCitaCorreo): Promise<void> {
    const clave = `cancelacion:${datos.citaId}:${datos.pacienteEmail.trim().toLowerCase()}`;
    await this.enviarUnaVez(
      clave,
      datos,
      'Cancelación de cita confirmada',
      this.cancelacionHtml(datos),
    );
  }

  private async enviarUnaVez(
    clave: string,
    datos: DatosCitaCorreo,
    asunto: string,
    html: string,
  ): Promise<void> {
    if (this.enviados.has(clave)) {
      this.logger.warn(
        `Correo duplicado omitido para la cita ${datos.citaId}.`,
      );
      return;
    }

    if (!this.validarDestinatario(datos.pacienteEmail)) {
      this.logger.warn(
        `Destino inválido omitido para la cita ${datos.citaId}.`,
      );
      return;
    }

    const remitente =
      this.config.get<string>('SMTP_FROM')?.trim() ||
      'MediControl <no-reply@medicontrol.local>';

    try {
      const resultado: SentMessageInfo = await this.transporter.sendMail({
        from: remitente,
        to: datos.pacienteEmail.trim(),
        subject: asunto,
        html,
        text: this.textoPlano(asunto, datos),
      });
      this.enviados.add(clave);
      this.logger.log(
        `Correo enviado para la cita ${datos.citaId}: ${String(resultado.messageId ?? '')}`,
      );
    } catch (error) {
      this.logger.error(
        `No fue posible enviar el correo de la cita ${datos.citaId}. La operación quedó registrada.`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private validarDestinatario(email: string): boolean {
    const destino = email?.trim();
    return (
      !!destino &&
      destino.length <= 180 &&
      !/[\r\n]/.test(destino) &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destino)
    );
  }

  private textoPlano(asunto: string, datos: DatosCitaCorreo): string {
    return `${asunto}\n\nPaciente: ${datos.pacienteNombre}\nMédico: ${datos.medicoNombre}\nEspecialidad: ${datos.especialidad}\nFecha: ${datos.fecha}\nHora: ${datos.hora}\n\nMediControl`;
  }

  private confirmacionHtml(datos: DatosCitaCorreo): string {
    return this.baseHtml(
      'Reserva confirmada',
      `Hola ${this.escape(datos.pacienteNombre)},`,
      'Tu cita médica fue reservada exitosamente.',
      datos,
      '#1f7a52',
    );
  }

  private cancelacionHtml(datos: DatosCitaCorreo): string {
    return this.baseHtml(
      'Cita cancelada',
      `Hola ${this.escape(datos.pacienteNombre)},`,
      'Tu cita médica fue cancelada exitosamente.',
      datos,
      '#a33a32',
    );
  }

  private baseHtml(
    titulo: string,
    saludo: string,
    mensaje: string,
    datos: DatosCitaCorreo,
    color: string,
  ): string {
    return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${titulo}</title>
</head>
<body style="margin:0;background:#f4f6f8;font-family:Arial,sans-serif;color:#17212b">
  <div style="max-width:600px;margin:32px auto;background:#ffffff;border:1px solid #dde3e8;border-radius:8px;overflow:hidden">
    <div style="background:${color};padding:24px">
      <h1 style="margin:0;font-size:24px;color:#ffffff">MediControl</h1>
    </div>
    <div style="padding:28px">
      <h2 style="margin:0 0 16px;font-size:20px">${titulo}</h2>
      <p style="line-height:1.6">${saludo}</p>
      <p style="line-height:1.6">${mensaje}</p>
      <table role="presentation" width="100%" style="border-collapse:collapse;margin:20px 0">
        <tr><td style="padding:10px;border-bottom:1px solid #e8ecef"><strong>Médico</strong></td><td style="padding:10px;border-bottom:1px solid #e8ecef">${this.escape(datos.medicoNombre)}</td></tr>
        <tr><td style="padding:10px;border-bottom:1px solid #e8ecef"><strong>Especialidad</strong></td><td style="padding:10px;border-bottom:1px solid #e8ecef">${this.escape(datos.especialidad)}</td></tr>
        <tr><td style="padding:10px;border-bottom:1px solid #e8ecef"><strong>Fecha</strong></td><td style="padding:10px;border-bottom:1px solid #e8ecef">${this.escape(datos.fecha)}</td></tr>
        <tr><td style="padding:10px"><strong>Hora</strong></td><td style="padding:10px">${this.escape(datos.hora)}</td></tr>
      </table>
      <p style="font-size:13px;color:#627080">Este mensaje fue generado automáticamente por MediControl.</p>
    </div>
  </div>
</body>
</html>`;
  }

  private escape(value: string): string {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }
}
