# Evidencias - Luis Felipe Calderón

## Rama

- Rama local: `feature/luis-nodemailer`
- Repositorio remoto: `https://github.com/Marlon1054xD/Backend_2do_Caso`
- Estado inicial: rama `main` limpia.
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
