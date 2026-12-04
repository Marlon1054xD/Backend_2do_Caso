## MediControl API

API REST académica con NestJS, TypeORM y MySQL. La aplicación conserva la configuración MySQL existente y requiere configurar JWT antes del arranque.

### Instalación y configuración

```bash
npm install
```

Copia `.env.example` como `.env` y configura `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` y `DB_NAME`. Define también `JWT_SECRET` con un valor aleatorio largo y `JWT_EXPIRES_IN` (por ejemplo, `1h`). El seed lee además `ADMIN_NOMBRE`, `ADMIN_EMAIL` y `ADMIN_PASSWORD` desde `.env`.

### Administrador inicial

```bash
npm run seed:admin
```

El comando crea el administrador solo si ese correo no existe; no modifica una cuenta existente.

### Arranque, documentación y pruebas

```bash
npm run start:dev
npm run build
npm test -- --runInBand
```

Swagger está disponible en `http://localhost:3000/docs`. Las rutas de usuarios requieren JWT; registra una cuenta paciente con `POST /auth/register`, inicia sesión con `POST /auth/login` y envía `Authorization: Bearer <access_token>` a `GET /usuarios/me`. Las rutas de administración requieren el rol `ADMIN`.

### Rate limit y CORS

Las rutas generales permiten 60 solicitudes por IP, método y ruta durante
60 segundos. `POST /auth/login` permite 5 solicitudes por IP durante
60 segundos; la sexta recibe `429 Too Many Requests` antes de validar las
credenciales. Al terminar la ventana, se puede intentar de nuevo. Configura los
límites y ventanas en milisegundos con `RATE_LIMIT_MAX`,
`RATE_LIMIT_WINDOW_MS`, `LOGIN_RATE_LIMIT_MAX` y
`LOGIN_RATE_LIMIT_WINDOW_MS`.

`CORS_ALLOWED_ORIGINS` es una lista separada por comas de orígenes exactos,
compartida por HTTP y Socket.IO. HTTP permite `GET`, `POST`, `PATCH` y
`OPTIONS`, junto con los headers `Authorization` y `Content-Type`. No se
requiere `Origin` para clientes como Postman.

Para demostrarlo, inicia la API con las variables de `.env` y usa el flujo de
[`docs/demo-rate-limit-cors.md`](docs/demo-rate-limit-cors.md).

### Rutas de seguridad

| Método | Ruta                | Acceso                            |
| ------ | ------------------- | --------------------------------- |
| POST   | `/auth/register`    | Público, crea únicamente PACIENTE |
| POST   | `/auth/login`       | Público                           |
| POST   | `/usuarios`         | ADMIN                             |
| GET    | `/usuarios`         | ADMIN                             |
| GET    | `/usuarios/me`      | Usuario autenticado               |
| PATCH  | `/usuarios/:id/rol` | ADMIN                             |
| POST   | `/medicos`          | ADMIN                             |
| GET    | `/medicos`          | Usuario autenticado               |
| PATCH  | `/medicos/:id`      | ADMIN                             |
| POST   | `/pacientes`        | ADMIN                             |
| GET    | `/pacientes`        | ADMIN                             |
| GET    | `/pacientes/me`     | PACIENTE                          |
| PATCH  | `/pacientes/me`     | PACIENTE                          |

Los DTO validan los cuerpos con whitelist estricta. Las respuestas de usuario nunca incluyen `password`; los correos duplicados responden `409 Conflict`.

El registro público crea `Usuario` y su perfil `Paciente` en una transacción y siempre asigna el rol `PACIENTE`. Para el contrato de perfiles y sus relaciones, consulta [docs/contrato-integracion.md](docs/contrato-integracion.md) y [docs/modelo-er.md](docs/modelo-er.md).

### Flujo de citas

Todas las rutas de citas requieren JWT. Registra/inicia sesión como paciente
con `POST /auth/register` y `POST /auth/login`, y conserva el token devuelto
para las solicitudes autenticadas. El `ADMIN` crea el perfil del médico con
`POST /medicos` (el usuario asociado debe tener rol `MEDICO`); el médico debe
estar activo y marcado como disponible.

El paciente reserva con `POST /citas`:

```json
{
  "medicoId": 8,
  "fecha": "2027-03-10",
  "hora": "14:30"
}
```

El perfil del paciente se deriva siempre del usuario autenticado: no se envían
`pacienteId` ni `estado`. `fecha` y `hora` expresan la hora local de negocio
`America/Bogota`; la fecha debe existir realmente y el turno ser futuro.
Horarios concurrentes del mismo médico se serializan dentro de una transacción;
un turno cancelado puede reservarse de nuevo, uno completado sigue ocupado.

`GET /citas` presenta todas las citas a `ADMIN` y filtra por perfil propio a
`MEDICO` y `PACIENTE`. La respuesta incluye solo el nombre e identificador del
paciente, y el nombre, identificador y especialidad del médico; nunca incluye
contraseñas. El médico completa sus citas programadas con
`PATCH /citas/:id/estado` y cuerpo `{"estado":"completada"}`. El paciente cancela
sus citas y `ADMIN` puede cancelar cualquiera con `PATCH /citas/:id/cancelar`.
No se pueden completar citas canceladas ni cancelar citas completadas.

La colección importable está en
[`postman/MediControl.postman_collection.json`](postman/MediControl.postman_collection.json).
Configura `baseUrl` y pega los tokens obtenidos para `adminToken`,
`medicoToken` y `pacienteToken`; el archivo no contiene credenciales reales.

### Notificaciones en tiempo real

Socket.IO está disponible en el namespace `/citas`. Define
`CORS_ALLOWED_ORIGINS` como una lista separada por comas de orígenes exactos
(por ejemplo, `http://localhost:5173`). La misma lista se aplica a HTTP y
Socket.IO.

Conecta enviando el JWT como `auth: { token }` (o en la cabecera
`Authorization: Bearer <token>`). Luego emite `citas:subscribe` sin datos o con
`{ "perfilId": 4 }`; el servidor valida el JWT, consulta el usuario y el perfil
actuales y solo permite un perfil propio. La confirmación llega como
`citas:subscribed`; una solicitud ajena recibe `citas:error`.

Las reservas, cancelaciones y finalizaciones válidas se envían a las salas del
paciente y del médico asignado con el evento `citas:actualizada`:

```json
{
  "id": 18,
  "fecha": "2027-03-10",
  "hora": "14:30:00",
  "estado": "programada"
}
```

La demo automatizada con un paciente, su médico y un perfil ajeno está en
[`docs/demo-websockets.md`](docs/demo-websockets.md).

<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observer](https://observer.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
