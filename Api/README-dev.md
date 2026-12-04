# API - Guía De Desarrollo

Esta guía explica cómo levantar, entender y modificar la API de Tinku sin depender de conocimiento tribal.

## 1. Requisitos

- Node.js 22, alineado con el monorepo y CI.
- npm.
- PostgreSQL local u hosteado con las extensiones usadas por los scripts de `database/`.
- Credenciales de Firebase Admin si se probará Storage.

## 2. Instalación

```bash
npm install
```

## 3. Variables De Entorno

Crear `.env` a partir de `.env.example`:

```env
DATABASE_URL=postgres://postgres:postgres@localhost:5432/tinku
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL=30d
GOOGLE_CLIENT_ID=
PORT=3003
FIREBASE_ADMIN_KEY_B64=
FIREBASE_STORAGE_BUCKET=
```

### Firebase Admin

`FIREBASE_ADMIN_KEY_B64` debe ser la clave JSON de Firebase convertida a base64.

PowerShell:

```powershell
$path = "C:\ruta\firebase-key.json"
[Convert]::ToBase64String([System.IO.File]::ReadAllBytes($path))
```

Linux/macOS:

```bash
base64 -w 0 firebase-key.json
```

No subir `.env`, claves JSON ni valores base64 al repositorio.

## 4. Comandos

Desarrollo con recarga al cambiar archivos en `src`:

```bash
npm run dev
```

Compilar TypeScript:

```bash
npm run build
```

Ejecutar compilado:

```bash
npm start
```

Seed:

```bash
npm run seed
```

Migraciones sobre bases existentes:

```bash
npm run db:migrate
```

### Datos demo para probar la App y el panel

`npm run seed:local` muestra el destino y el alcance sin escribir datos. Para cargarlos, configurar `NODE_ENV=development`, una `DATABASE_URL` con host `localhost`, `127.0.0.1` o `::1`, y `SEED_LOCAL_PASSWORD` en el `.env` local ignorado por Git. La contraseña debe cumplir las reglas del registro: al menos ocho caracteres, una mayúscula y un número.

```bash
npm run db:migrate
npm run seed:local
npm run seed:local -- --apply
```

El seed completo es independiente de `npm run seed -- --test-users`; no se ejecuta durante el arranque, CI ni despliegue. Requiere permisos de dueño sobre las tablas locales para suspender y restaurar, dentro de la misma transacción, únicamente el trigger que encola push. No desactiva validaciones económicas ni de integridad. Todos los cambios se confirman juntos o se revierten si hay un error; nunca reconstruye el esquema.

Las cuentas `partner@test.com` y `admin@test.com` quedan activas y verificadas con los roles socio y administrador. También prepara `user@test.com` como comprador y `applicant@tinku.local` para solicitudes de cambio a socio. Las cuatro usan `SEED_LOCAL_PASSWORD`; ejecutar `--apply` vuelve a establecer esa credencial para esas cuentas locales. No cambia contraseñas de otras cuentas. Cada cuenta recibe **20.000 Tinkus una sola vez** mediante un ajuste administrativo registrado. Las compras, reservas, publicaciones y promociones consumen ese saldo normalmente; repetir el seed no lo recarga.

| Apartado | Datos y escenario |
| --- | --- |
| Negocios | Seis negocios/servicios con prefijo `[Demo]`: activos, uno pendiente y uno sin dueño para reclamar; horarios, redes, certificación y solicitud de edición. |
| Productos y marketplace | Siete productos, cinco publicaciones, volúmenes pequeño/mediano/grande, producto agotado e inactivo; diez pedidos pagados, en preparación, listos, entregados o cancelados. |
| Comprador | `user@test.com` tiene ocho pedidos y reservas; el socio también tiene dos compras de la tienda del administrador. |
| Almacenes | Tres almacenes, uno pendiente; zonas y estantes, inventario, historial y envíos pendientes, aprobados y enviados. El socio es responsable de los almacenes demo. |
| Eventos | Seis eventos: uno para validar entradas el día de la carga, futuros gratuitos y de pago, uno de varios días, uno pendiente y otro cancelado. Las reservas del comprador y administrador generan tickets y días mediante RPC. |
| Turismo y transporte | Tres lugares con tags, favoritos, visitas y reseñas; tres líneas demo con **366 puntos** ordenados entre ida y vuelta, próximas a los negocios y lugares. |
| Economía y administración | Suscripción demo activa, solicitudes de monedas/suscripción/cambio de rol, retiro pendiente, auditoría, métricas de vistas, etiquetas y reseña reportada. |
| Otros | Dos puntos de recarga relacionados con almacenes, portadas de muestra y notificaciones con navegación al contenido. |

Los recorridos **Centro - Recoleta**, **Eje Heroinas** y **Prado - Parque** son trazados sintéticos alrededor de Cochabamba; no representan líneas oficiales verificadas. Se ven desde Transporte y desde las relaciones de transporte de negocios, eventos y turismo. En cada sentido, `stop_order` comienza en cero y no tiene huecos. Para los contenidos demo se calculan relaciones cercanas a 1.000 metros sin reemplazar las asociaciones de otros registros.

`scripts/seedLocalData.ts` contiene los controles de entorno y prepara las cuentas. `database/fixtures/local-demo.sql` contiene los escenarios y utiliza funciones temporales, sin agregar tablas o funciones permanentes. Las filas se identifican por nombres, códigos y referencias estables; repetir el comando conserva los estados ya avanzados y evita cobrar dos veces las compras demo. Las fechas se calculan al crear cada evento y no se reprograman al repetir la carga: el escenario de entrada “Feria de hoy” se usa ese día; para fechas posteriores se puede crear otro evento desde el cliente.

Las imágenes públicas de muestra se sirven desde `placehold.co` y requieren Internet. El seed no sube archivos a Firebase, no envía correos ni encola notificaciones push. Las fotos opcionales previas al retiro y los documentos privados se adjuntan desde los formularios habituales. Las solicitudes demo de pago **no tienen comprobante**, por lo que su aprobación debe fallar hasta adjuntar uno válido: para recorrer el flujo completo desde la App, cancelar la solicitud demo correspondiente, iniciar una compra nueva y cargar un comprobante de prueba. La suscripción demo inicial no representa un pago real ni acredita su beneficio económico. Stripe, Google, correo y Storage siguen necesitando sus configuraciones de desarrollo.

Para probar desde un teléfono físico, mantener la API local disponible en la red y configurar la App con la IP LAN del equipo y el puerto de API (`3003` por defecto), no con `localhost`. El seed no cambia los defines de la App ni los dominios productivos.

## 5. Base De Datos

Scripts actuales:

- `database/01-db.sql`: extensiones, enums, tablas e índices.
- `database/02-functions.sql`: RPC y funciones de negocio.
- `database/03-triggers.sql`: triggers.
- `database/04-init.sql`: inicializacion de seguridad para API propia.
- `database/05-jobs.sql`: jobs `pg_cron`.
- `database/migrations/`: cambios incrementales para bases locales u hosteadas que ya existen.
- `database/db.sql`: snapshot/archivo de referencia; no asumir que reemplaza a la serie numerada sin compararlo.

Orden sugerido para reconstrucción:

```text
01-db.sql
02-functions.sql
03-triggers.sql
04-init.sql
05-jobs.sql
```

Advertencia: `01-db.sql` borra el schema `public`.

Para bases existentes, no ejecutar la serie numerada completa salvo que se quiera reconstruir todo. Usar la migración puntual correspondiente, por ejemplo:

```bash
npm run db:migrate
```

Las migraciones deben nombrarse con formato `0001_nombre_descriptivo.sql`, `0002_otro_cambio.sql`, etc. El runner crea `schema_migrations` y registra checksum para evitar repetir o editar migraciones ya aplicadas.

## 6. Estructura Del Código

```text
src/
  config/        clientes externos: PostgreSQL, Firebase, media
  constants/     enums compartidos en backend
  controllers/   capa HTTP
  dao/           acceso a tablas/RPC mediante cliente PostgreSQL compatible
  dto/           tipos de entidades
  helper/        utilidades de dominio
  middlewares/   auth y roles
  routes/        endpoints Express
  services/      reglas de negocio
  types/         tipos globales Express/media/location
  utils/         helpers generales
  validation/    schemas Zod
```

Flujo estándar:

```text
Route -> Middleware -> Controller -> Service -> DAO -> PostgreSQL
```

## 7. Autenticación Y Roles

`authMiddleware`:

- lee `Authorization: Bearer <token>`;
- valida el JWT de acceso emitido por la API;
- carga el usuario y valida su estado;
- calcula permisos efectivos desde el rol y los labels asignados;
- expone el usuario autenticado y sus permisos para la autorización de la ruta.

`roleMiddleware([...])`:

- actúa como adaptador de compatibilidad de las rutas existentes hacia las políticas RBAC centrales.

Las rutas pueden usar `permissionMiddleware` para exigir permisos efectivos. Las comprobaciones de ownership y reglas del servicio/RPC se mantienen en las operaciones correspondientes. Ver `docs/02-roles-permissions.md` y `src/middlewares/`.

## 8. Cómo Agregar Una Entidad

Seguir el patrón existente:

```text
src/dto/<entity>.dto.ts
src/validation/<entity>.validation.ts
src/dao/<entity>.dao.ts
src/services/<entity>.service.ts
src/controllers/<entity>.controller.ts
src/routes/<entity>.routes.ts
```

Después registrar la ruta en `src/index.ts`.

Checklist:

- Validar input con Zod en controller o service.
- Mantener lógica de negocio en service.
- Mantener queries/RPC en DAO.
- Revisar permisos en middleware/service/RPC si la tabla maneja datos protegidos.
- Actualizar `docs/04-database.md` y `docs/05-enums.md` si cambia DB.
- Crear una migración en `database/migrations/` cuando el cambio de DB deba aplicarse sobre bases existentes.
- Actualizar `docs/api` o Postman si cambia la API pública.
- Para creaciones con adjuntos, reutilizar `createEntityWithMedia` y el protocolo JSON/multipart existente.
- Revisar los consumidores de App y Web cuando cambien campos. Las condiciones financieras, la entrada de negocios y la política de adjuntos se mantienen en `contracts/` y se regeneran desde la raíz con `npm run contracts:generate`. Ver [contratos compartidos](../contracts/README.md).
- Actualizar documentación de comportamiento y límites en la misma entrega. Ver [mantenimiento de formularios](docs/01-architecture.md#formularios-y-mantenimiento-en-el-monorepo).

## 9. Flujos Que Requieren Cuidado

- Wallets no deben editarse directamente desde controllers.
- Gastos de Tinkus deben pasar por RPC como `perform_tinku_spend`.
- Creación con cargo usa RPC:
  - `create_business_with_charge`
  - `create_event_with_charge`
  - `create_discount_with_charge`
  - `create_boost_with_charge`
  - `create_product_publication_with_charge`
- Pagos y suscripciones pasan por `payment_requests`.
- Reservas con pago usan `create_reservation_with_payment`.
- Updates de negocio/evento pasan por `entity_updates` y aprobación admin.

## 10. Deploy Con PM2

```bash
npm run build
pm2 start dist/index.js --name tinku-api
```

Reinicio:

```bash
pm2 restart tinku-api
```

## 11. Problemas Conocidos Para Revisar

- Wallet queda como lectura/creación idempotente; los cambios de saldo deben seguir pasando por RPC económicas como `apply_transaction`, `perform_tinku_spend`, `transfer_tinku` o flujos específicos.
- Cashout ya tiene solicitud, aprobación/rechazo y auditoría; queda pendiente integrar proveedor externo real y definir reverso operativo si el pago externo falla después del descuento.
- No se agrega validación automática de SQL ni scripts de test fuera de seeds por decisión del proyecto; el SQL de `database/01-db.sql`, `02-functions.sql`, `04-init.sql` y `05-jobs.sql` sigue siendo la fuente para migraciones.
- Las rutas críticas revisadas quedaron restringidas por rol donde corresponde, pero cualquier ruta nueva debe revisarse contra `docs/api/routes.md` y RLS antes de exponerse.
- El manejo de errores quedó más consistente con `handleError` y `AppError`; al agregar services nuevos, usar mensajes conocidos o `AppError` para evitar respuestas 500 innecesarias.
