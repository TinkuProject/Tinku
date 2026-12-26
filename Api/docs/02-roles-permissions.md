# Roles y permisos vigentes

La [guía de registradores](../../docs/registrar-permissions.md) detalla pantallas,
capacidades, estados y operación del equipo. Los
[cargos y reglas comerciales](../../docs/business-rules.md) se mantienen aparte.

## Roles

| Rol | Alcance |
|---|---|
| `user` | Cuenta personal, compras, reservas e interacciones autenticadas. |
| `partner` | Funciones comerciales propias, con titularidad y cargos. |
| `registrar` | Captación de negocios/servicios, sobre fichas asignadas y según capacidades individuales. |
| `admin` | Administración operativa; crea y gestiona registradores de su equipo. |
| `master` | Control global, creación de roles elevados y gestión de autorización. |

El invitado consulta contenido público sin ser un rol persistido. El registro
público siempre crea `user`. Ser socio, tener permisos y tener una suscripción
son conceptos distintos. No se agrega aquí la cuenta comercial por titular.

## Autorización de peticiones

1. `authMiddleware` verifica el JWT y consulta usuario activo/verificado y rol
   actual en la base. Compara `auth_version` para rechazar sesiones revocadas.
2. Para roles no registradores combina `role_permissions` con permisos de
   `user_labels` y `label_permissions`. Las etiquetas agregan; no revocan.
3. Para `registrar`, conserva acceso de cuenta y las capacidades permitidas de
   `registrar_accounts`, solo con responsable administrativo activo. No hereda
   administración general ni funciones comerciales por una etiqueta.
4. `permissionMiddleware` aplica las capacidades HTTP generales. `roleMiddleware`
   conserva la compatibilidad de rutas existentes. Las rutas de captación aplican
   además rol real, capacidad, equipo, asignación, versión y estado en servicios.
5. Los demás módulos conservan controles de propiedad, rol, estado y SQL.
   La interfaz nunca sustituye la autorización del servidor.

`authorization.manage` exige expresamente máster. La creación y modificación de
cuentas administrativas también exige rol real en la política central, por lo que
una etiqueta de administración general no permite crear admin/máster.

## Capacidades HTTP generales

| Código | Concesión inicial por rol |
|---|---|
| `account.access` | user, partner, registrar, admin, master |
| `partner.access` | partner |
| `payment_request.create` | user, partner |
| `owned_content.manage` | partner, admin, master |
| `administration.manage` | admin, master |
| `authorization.manage` | master |

La matriz muestra las concesiones de migración; las asignaciones efectivas
residen en cada base. Máster no omite automáticamente controles de propiedad o
transición ni hereda todo código comercial. Los permisos financieros granulares
que no consumen rutas/servicios no deben presentarse como controles operativos.

## Capacidades del registrador

Se definen en [access/policy.json](../../contracts/access/policy.json), con salida
generada para API, App y Web:

- `registration.read_assigned`: base obligatoria.
- `registration.create`: alta de fichas.
- `registration.edit_assigned`: edición de borradores/propuestas asignadas.
- `registration.submit`: envío a revisión.
- `registration.attach_evidence`: carga de documentación privada.

Las nuevas cuentas reciben la configuración inicial del contrato. Admin administra
solo capacidades delegables de su equipo. Máster administra todos los equipos y
puede cambiar de responsable a un registrador. La asignación de estas capacidades
es independiente de las etiquetas globales, cuya gestión continúa reservada a máster.

## Jerarquía de cuentas

`withAccountAdministrator` relee al actor y serializa las mutaciones de cuentas;
`assertAccountTarget` comprueba el destino. La creación administrativa aplica
la misma jerarquía dentro de la transacción de alta, wallet y auditoría.

- Admin puede crear cuentas comunes, socios y registradores, pero no admin/máster.
- Admin no puede editar, promover, suspender o borrar otros admin/máster, ni operar
  sobre registradores de otro equipo mediante rutas genéricas.
- Máster puede crear cualquier perfil y administrar sus roles/estados. Al convertir
  una cuenta existente en registrador, la misma transacción asigna al máster como
  responsable y las capacidades iniciales; luego puede cambiar su equipo.
- Las cuentas `@tinku.local` y la propia eliminación permanecen protegidas.
- PostgreSQL impide quitar al último máster activo y verificado.
- La baja de registrador se hace suspendiendo; no se elimina su historial.
- Cambios de acceso incrementan la versión de sesión y revocan refresh tokens.
- `/users/me` sigue impidiendo cambiar rol o estado.

Web reserva `/usuarios` a máster y ofrece `/equipo` para la gestión limitada de
registradores. App dispone de la misma gestión y de una sección general de cuentas
para máster. Las comprobaciones por rol en las interfaces complementan las del servidor.

## Titularidad y captación

La ficha registra creador y responsable, independientes del dueño del negocio.
El borrador no es una publicación. Solo administración aprueba y publica una ficha
sin dueño; el registrador no obtiene acceso comercial por haberla cargado.
Los cambios sobre un negocio publicado requieren revisión nueva y comparación
contra su versión publicada anterior.

Los helpers de `role.helper.ts` y los servicios conservan las reglas de propiedad
de los otros módulos. Admin/máster omiten titularidad solo donde el flujo lo admite.
Otorgar una capacidad no modifica automáticamente cobros, propiedad ni estados.
