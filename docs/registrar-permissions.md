# Registradores y permisos

## Perfiles y alcance

| Acción | Registrador | Admin | Máster |
|---|---|---|---|
| Crear fichas de captación | Con capacidad asignada | Mediante su operación administrativa existente | Mediante su operación administrativa existente |
| Consultar fichas de captación | Solo asignadas | Las de su equipo | Todas |
| Editar borradores y proponer cambios publicados | Solo asignadas y con capacidad | Revisa; puede recuperar la publicación como borrador | Igual, sobre todos los equipos |
| Enviar a revisión | Con capacidad, sobre fichas asignadas | No se autoenvía como registrador | No se autoenvía como registrador |
| Aprobar/devolver | No | Fichas de su equipo | Todas |
| Crear/suspender/reactivar registradores | No | Su equipo | Todos |
| Elegir capacidades de captación | No | Lista limitada, en su equipo | Todos los equipos |
| Cambiar responsable administrativo del registrador | No | No | Sí |
| Crear admin/máster | No | No | Sí |
| Administrar autorización global | No | No | Sí |
| Gestionar ventas, wallet o estadísticas del comercio por haberlo cargado | No | Según sus permisos administrativos existentes | Según controles del módulo |

Admin conserva las operaciones existentes sobre cuentas comunes y socios, con
protección de los roles superiores y de registradores de otro equipo. Máster
crea cualquier perfil; las cuentas de sistema `@tinku.local` permanecen protegidas.
No se permite quitar, suspender o degradar al último máster activo y verificado.
Máster puede convertir una cuenta existente en registrador: se asigna a su equipo
con las capacidades iniciales dentro de la misma transacción. Cambiar de perfil
no borra sus datos o negocios anteriores, pero cambia el acceso a esos módulos.
El control global no elimina validaciones de saldo, duplicados o estados.

## Dónde se utiliza

- **App:** menú lateral o Cuenta → **Fichas de captación** y **Registradores**.
  El inicio del registrador muestra su bandeja de fichas. Máster dispone además
  de **Administrar todas las cuentas** desde la sección de registradores.
- **Web:** `/registros` y `/equipo`. El registrador inicia en `/registros`.
  Máster mantiene `/usuarios` para la administración general de cuentas.
- Las pantallas consultan las capacidades efectivas al cargar el módulo. API
  vuelve a autorizarlas en cada operación; ocultar botones no concede ni limita
  acceso por sí solo.

## Capacidades y equipo

La fuente compartida es [access/policy.json](../contracts/access/policy.json).
Las capacidades concedidas a cada cuenta se guardan en `registrar_accounts`.

| Código | Operación |
|---|---|
| `registration.read_assigned` | Consultar fichas asignadas. Es la capacidad base obligatoria. |
| `registration.create` | Guardar una nueva ficha asignada a sí mismo. |
| `registration.edit_assigned` | Modificar borradores, corregir devoluciones y proponer una revisión de lo publicado. |
| `registration.submit` | Enviar el borrador guardado a revisión. |
| `registration.attach_evidence` | Adjuntar documentación privada a una ficha que no está en revisión. |

Las cuentas nuevas reciben las cinco capacidades; admin/máster pueden retirar
las opcionales. No se aceptan códigos arbitrarios ni etiquetas administrativas
en ese formulario. Para un registrador, las concesiones generales por etiquetas
y por rol no habilitan funciones comerciales o administrativas: su acceso de
trabajo usa exclusivamente la lista permitida y su asignación.

Cada registrador tiene un responsable administrativo. Admin gestiona su equipo;
máster puede cambiarlo de equipo. Si el responsable deja de ser admin/máster
activo, el canal laboral del registrador se bloquea hasta reasignarlo. Suspender
no borra fichas ni documentos; administración puede reasignarlas a otro
registrador activo del equipo. Máster puede hacerlo entre equipos.

Cambiar acceso del registrador revoca sus refresh tokens e incrementa
`users.auth_version`: los access tokens anteriores también se rechazan. El
registrador debe volver a iniciar sesión. Los cambios administrativos de rol o
estado de otras cuentas también invalidan sus sesiones anteriores.

## Flujo de una ficha

1. **Borrador (`draft`):** formulario de negocio/servicio con ubicación, categoría,
   contacto, horarios, redes y fotografías. Guarda información válida sin publicar
   todavía un registro en `businesses`.
2. **En revisión (`submitted`):** exige categoría activa del tipo correcto y al
   menos un horario. El registrador no puede editar ni adjuntar documentos durante
   la revisión. Se notifica al responsable administrativo.
3. **Aprobada (`approved`):** admin/máster revisa y escribe un comentario. La
   primera aprobación crea el negocio activo, validado y sin dueño. Se guardan
   fotos, horarios, redes y relaciones de transporte en la misma transacción.
4. **Devuelta (`rejected`):** conserva ficha y comentario para corregir y reenviar.
   Si era una revisión posterior, el negocio publicado anterior no cambia.

El registrador puede editar una ficha aprobada si conserva la capacidad y la
asignación. Esto abre un nuevo borrador: la publicación anterior sigue vigente
hasta aprobar la revisión. Un control de versión impide guardar sobre otra edición
de la ficha. Una comparación con la última publicación impide sobrescribir
cambios realizados por otros canales, incluida la asignación de dueño.

Ante ese conflicto, administración puede **Recuperar ficha publicada como
borrador**, con confirmación: reemplaza la propuesta por el contenido publicado
actual y permite preparar una revisión nueva. No modifica la publicación por esa
acción. La ficha conserva creador y responsable, distintos del dueño comercial.

## Imágenes, documentación y reintentos

- Se reutilizan el formulario y contrato de negocio de cada cliente.
- Hasta seis fotos de presentación; se preparan como imágenes destinadas a
  publicación y se almacenan con URL pública. No adjuntar documentos privados
  como fotografías del negocio.
- Evidencia opcional: una imagen/PDF por envío y hasta diez documentos distintos
  por ficha. Se almacena privada. Su lectura exige acceso a la ficha y emite una
  URL firmada de quince minutos. La huella del archivo evita duplicar reintentos.
- Las altas/ediciones conservan `Idempotency-Key`; reutilizarla con otro contenido
  devuelve conflicto. Un fallo de archivo revierte el guardado y trata de limpiar
  los objetos nuevos. Storage no forma parte de la transacción PostgreSQL.
- Los archivos anteriores se conservan cuando aún forman parte de la publicación
  o de su trazabilidad; quitar una foto de la propuesta no elimina de inmediato
  un objeto utilizado por el negocio publicado.
- Envíos, revisiones, reasignaciones, documentos y cambios de acceso dejan auditoría.
  Las notificaciones del flujo abren la bandeja de captación en App.

## Reglas económicas

La carga por este canal no debita al registrador. Su aprobación no cobra un alta
comercial ni convierte al registrador en socio o dueño. Reclamar después un
negocio aprobado continúa por el flujo de titularidad existente.

El socio que crea negocios/servicios por su flujo comercial sigue pagando
`business_create_cost` desde el primero. Las exenciones de admin/máster y el
cobro de almacenes mantienen sus [reglas actuales](business-rules.md).
No se implementan el primer negocio gratuito general, planes por titular ni
colaboradores comerciales con este módulo.

## API y mantenimiento

- `GET /registrars/me`: capacidades actuales y catálogo de presentación.
- `GET/POST /registrars`, `PATCH /registrars/:id`: equipo y acceso.
- `GET /registrars/managers`: responsables disponibles, solo máster.
- `GET/POST /business-registrations`, `GET/PUT /business-registrations/:id`:
  listado paginado, alta, lectura y edición de borradores.
- `POST /:id/submit`, `POST /:id/review`, `PATCH /:id/assignment` y
  `POST /:id/sync-published`, bajo `/business-registrations`.
- `POST /:id/evidence` y `GET /:id/evidence/:assetId`: documentación privada.

Las transiciones y ediciones de fichas existentes exigen su `version`; las altas y ediciones multipart
envían el JSON en `data` y fotografías en `files`. Evidencia usa el campo `file`.
Los listados devuelven `items` y `next_cursor`; `before` permite continuar.

Las migraciones `0046`–`0048` agregan el rol, persistencia y guardas. La adición
del enum se confirma antes de utilizarlo; el runner de migraciones lo hace por
archivo. No editar migraciones aplicadas. Nuevos roles/capacidades requieren
contrato, migración y autorización de los consumidores.

El consentimiento formal, seguimiento comercial por plazos y nuevas suscripciones
siguen fuera de este módulo. Tener un documento adjunto no implementa esos flujos.
