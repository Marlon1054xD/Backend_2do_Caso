# Demo de notificaciones de citas

La prueba `src/citas/citas.gateway.spec.ts` levanta un servidor Socket.IO local
con perfiles aislados y demuestra el flujo sin conectarse a una base de datos:

1. Conecta un paciente, el médico asignado y otro paciente usando sus JWT.
2. Cada cuenta se suscribe con su propio `perfilId`; el servidor confirma la
   identidad y el perfil derivados de la base de datos.
3. El intento del usuario ajeno de suscribirse al perfil del paciente recibe
   `citas:error`. Después puede suscribirse a su perfil propio.
4. Una actualización de cita llega al paciente y al médico asignado; el
   usuario ajeno no la recibe.
5. Las conexiones sin token y con JWT inválido son rechazadas.

Para ejecutar la demo:

```bash
npm test -- --runInBand src/citas/citas.gateway.spec.ts
```

Un cliente real usa el namespace `/citas` y envía el token en el handshake:

```ts
const socket = io(`${baseUrl}/citas`, { auth: { token } });
socket.emit('citas:subscribe', { perfilId });
socket.on('citas:subscribed', console.log);
socket.on('citas:actualizada', console.log);
socket.on('citas:error', console.error);
```

No se aceptan IDs de perfil como autoridad: el perfil y la sala se determinan
en el servidor desde el usuario autenticado. `perfilId` solo permite detectar
y rechazar explícitamente intentos de suscripción cruzada.

## Resultados de validación local

Verificado el 5 de diciembre de 2026:

- `npm run build`: correcto.
- `npm run lint`: correcto.
- `npm test -- --runInBand`: 12 suites y 42 pruebas pasaron.
- La prueba de integración de Socket.IO confirmó que paciente y médico reciben
  la actualización, el perfil ajeno no la recibe, y los intentos sin JWT o con
  perfil ajeno son rechazados.
