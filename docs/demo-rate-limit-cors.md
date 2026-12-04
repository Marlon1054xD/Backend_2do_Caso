# Demo de rate limit y CORS

## Preparar el servidor

1. Copia `.env.example` a `.env` y configura la base de datos y el secreto JWT
   como se explica en el README.
2. Deja `CORS_ALLOWED_ORIGINS=http://localhost:5173` y los valores por defecto
   `RATE_LIMIT_MAX=60`, `RATE_LIMIT_WINDOW_MS=60000`,
   `LOGIN_RATE_LIMIT_MAX=5` y `LOGIN_RATE_LIMIT_WINDOW_MS=60000`.
3. Inicia la API con `npm run start:dev`.

## Probar el límite del login

Envía seis solicitudes `POST http://localhost:3000/auth/login` con el mismo
cuerpo y desde la misma IP en menos de 60 segundos. Por ejemplo, repite seis
veces en Postman:

```json
{
  "email": "no-existe@example.com",
  "password": "incorrecta"
}
```

Las primeras cinco solicitudes llegan a la autenticación y contestan según las
credenciales; la sexta devuelve `429 Too Many Requests` con `Retry-After`.
Espera 60 segundos desde la primera solicitud y repite: una nueva solicitud
debe llegar a la autenticación. La prueba automatizada cubre los seis intentos
y el reinicio de la ventana sin depender de la base de datos.

## Probar CORS

Haz un preflight con origen permitido:

```powershell
curl.exe -i -X OPTIONS http://localhost:3000/auth/login `
  -H "Origin: http://localhost:5173" `
  -H "Access-Control-Request-Method: POST" `
  -H "Access-Control-Request-Headers: authorization,content-type"
```

Debe responder con `Access-Control-Allow-Origin: http://localhost:5173`,
métodos `GET,POST,PATCH,OPTIONS` y headers `Authorization,Content-Type`.

Repite el preflight con un origen no permitido:

```powershell
curl.exe -i -X OPTIONS http://localhost:3000/auth/login `
  -H "Origin: http://sitio-no-permitido.example" `
  -H "Access-Control-Request-Method: POST" `
  -H "Access-Control-Request-Headers: authorization,content-type"
```

La respuesta no debe incluir `Access-Control-Allow-Origin`. Una solicitud
Postman normal, sin header `Origin`, sigue funcionando; CORS restringe la
lectura desde navegadores, no sustituye JWT ni roles.

Ejecuta la verificación sin infraestructura de base de datos:

```bash
npm test -- --runInBand src/rate-limit.guard.spec.ts src/cors.spec.ts
```
