# Evidencias - Luis Felipe Calderón

## Rama

- Rama local: `feature/luis-evidencia-smtp`
- Repositorio remoto: `https://github.com/Marlon1054xD/Backend_2do_Caso`
- Base: `main` (`28f721a`); Nodemailer ya está integrado por el PR #4.
- La rama de evidencia no tiene commit ni push.
- Push y merge: no realizados.

## Implementación verificada

- `src/mail/mail.service.ts`: transporte SMTP Nodemailer, validación de destinatario, plantillas HTML, alternativas de texto y aislamiento de errores SMTP.
- `src/mail/mail.module.ts`: módulo reutilizable exporta `MailService`.
- `src/citas/citas.service.ts`: envía confirmación después de guardar una reserva y cancelación después de guardar la cancelación.
- `src/citas/citas.module.ts`: importa `MailModule`.
- `.env.example`: incluye variables SMTP sin valores reales.
- `src/mail/mail.service.spec.ts`: confirmación HTML, destinatario inválido, duplicados y error SMTP.
- `src/citas/citas.service.spec.ts`: llamadas de correo en reserva y cancelación exitosas, sin correo en conflicto inválido.

## Comandos ejecutados

```powershell
npm install nodemailer@^7.0.11
npm install --save-dev @types/nodemailer@^7.0.5
npm ls nodemailer @types/nodemailer
npm run build
npm test -- --runInBand src/citas/citas.service.spec.ts src/mail/mail.service.spec.ts
npm test -- --runInBand
npm run lint
```

## Resultados

- Dependencias resueltas: `nodemailer@7.0.13`, `@types/nodemailer@7.0.12`.
- Compilación: aprobada.
- Pruebas focalizadas: 2 suites, 14 pruebas aprobadas.
- Regresión completa: 11 suites, 39 pruebas aprobadas.
- Lint: aprobado.
- No se realizó envío SMTP real en estas pruebas: se utilizaron dobles controlados.

## Observaciones

- `npm install` informó 29 vulnerabilidades en el árbol de dependencias y advertencias de motor de Node para dependencias Angular presentes en el proyecto. No se aplicó `npm audit fix --force` para evitar cambios incompatibles.
- Las credenciales SMTP reales no están incluidas en el repositorio.
- El correo no se almacena en la base de datos ni revierte una cita si falla el envío.

## Evidencia de envío SMTP real

**Estado: pendiente.** El 2026-12-05 no existe `.env` local en el checkout y no se proporcionaron credenciales SMTP ni una base de datos de prueba. No se crearon credenciales ficticias, no se intentó conectar a un buzón externo y no se afirma que haya llegado correo real. `.env.example` contiene solo valores de muestra y `.gitignore` excluye `.env`.

### Verificaciones locales ejecutadas

Se restauraron las dependencias bloqueadas con `npm ci` (sin cambios al manifiesto ni al lockfile). Con transporte SMTP simulado:

- `npm test -- --runInBand src/citas/citas.service.spec.ts src/mail/mail.service.spec.ts`: 2 suites y 17 pruebas aprobadas.
- `npm run build`: aprobado.
- `npm run lint`: aprobado.
- Las pruebas comprueban destinatario, asunto y datos HTML para confirmación y cancelación.
- Una colisión de horario y una cancelación no autorizada o de cita completada no generan correo.
- Si Nodemailer rechaza el envío, tanto la reserva como la cancelación ya guardadas siguen devolviendo éxito; el error queda registrado. Esto verifica el aislamiento local, no la recepción en un buzón.

`npm ci` informó 34 vulnerabilidades en el árbol de dependencias. No se ejecutó `npm audit fix` ni se cambiaron dependencias porque no forman parte de esta verificación.

### Pasos pendientes para confirmar recepción

1. Configurar localmente las variables de base de datos y SMTP de `.env.example` en `.env`; usar un paciente de prueba cuyo correo sea el buzón controlado y un médico de prueba disponible. No guardar credenciales en este README ni en Git.
2. Iniciar la API y autenticar al paciente de prueba.
3. Enviar `POST /citas` con el `medicoId` de prueba, una fecha futura en `America/Bogota` y hora disponible. Guardar el `id` devuelto.
4. Confirmar en el buzón el HTML con asunto **Reserva de cita confirmada**, enviado al correo del paciente, y verificar médico, especialidad, fecha y hora contra la respuesta del POST.
5. Enviar `PATCH /citas/:id/cancelar` con ese ID.
6. Confirmar el HTML con asunto **Cancelación de cita confirmada**, mismo destinatario y los mismos datos de la cita.
7. Repetir una reserva para un horario ocupado o cancelar una cita no cancelable; comprobar que no se genera otro mensaje. Repetir con SMTP no disponible y comprobar que el estado guardado no se revierte.

Registrar aquí los resultados reales, sin incluir tokens, contraseñas ni datos personales, cuando se disponga de ese entorno y buzón.
