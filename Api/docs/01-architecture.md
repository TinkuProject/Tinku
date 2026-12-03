# Arquitectura

## Descripción general

La arquitectura de Tinku está diseñada como un conjunto de módulos desacoplados que interactúan entre sí mediante contratos claros. El objetivo es permitir crecimiento del sistema, facilitar mantenimiento y garantizar control sobre operaciones críticas, especialmente las económicas.

El sistema permite acceso público a contenido sin autenticación, restringiendo las acciones de interacción y operaciones económicas a usuarios autenticados.

Implementación actual:

* API HTTP con Express en `src/index.ts`.
* Separación por `routes`, `controllers`, `services`, `dao`, `validation` y `dto`.
* PostgreSQL como base de datos y RPC.
* Autenticacion propia con JWT y soporte de Google Sign-In.
* Firebase Admin para storage.
* Validación de entrada con Zod.
* Autorización HTTP principalmente por roles mediante `authMiddleware` y `roleMiddleware`.
* Middleware, services y funciones `SECURITY DEFINER` para proteger operaciones críticas.

## Formularios y mantenimiento en el monorepo

App usa Flutter/Dart y Web usa Next.js/React. Cada cliente conserva sus componentes visuales, estado y acceso a capacidades de la plataforma. La lógica de autorización, cobros, unicidad y persistencia se ejecuta en API/PostgreSQL. Esta distribución respeta las carpetas actuales de cada componente.

### Fuentes y consumidores actuales

| Responsabilidad | Fuente actual | Consumo en clientes |
|---|---|---|
| Campos aceptados de un negocio | `contracts/business/openapi.json` | API utiliza el esquema generado; App utiliza el DTO de entrada y validadores generados; Web valida y serializa mediante el código generado. |
| Reglas de negocio, cargos y duplicados | Servicios de API y funciones/migraciones PostgreSQL | Ambos clientes envían la operación y presentan el resultado. |
| Creación con archivos y datos relacionados | `Api/src/services/entity-creation.service.ts` | `BaseService.createDataWithFiles` en App y `useEntityCreation` en Web preparan el mismo protocolo. |
| Tipos y límites de adjuntos | `contracts/media/policy.json` | API, `UploadPreparation` de App y `prepareUploadFiles` de Web consumen constantes generadas, con límites por contexto. |
| Enums financieros y condiciones comerciales | `contracts/finance/openapi.json` | `generate.cjs` produce los archivos de API, App y Web; CI comprueba su sincronización. |
| Precios, beneficios y cierre de pagos | `Api/src/services/finance/` y funciones `finance_*` de PostgreSQL | App utiliza el checkout común; Web consulta y administra pagos según los permisos. |
| Etiquetas y restricciones de campos de negocios | `contracts/business/openapi.json` | Los controles existentes leen las reglas y las variantes de etiqueta de App/Web generadas. |
| Orden y controles de formulario | Vistas/widgets de App y componentes de Web | Se mantienen por plataforma. No existe un generador de layouts. |

Las rutas de esta tabla parten de la raíz del repositorio. Los contratos cubren condiciones financieras, entrada de negocios y adjuntos. Las solicitudes financieras completas, los modelos de respuesta de negocios y todos los historiales/clientes REST todavía no están cubiertos por generación. Ver [fuentes, generación y alcance](../../contracts/README.md).

### Creación de negocios y comprobantes

1. El cliente recoge los campos y prepara los archivos con las herramientas de su plataforma.
2. Envía JSON cuando no hay adjuntos o multipart con el objeto JSON en `data` y los archivos en `files`. La clave UUID `Idempotency-Key` identifica el intento dentro del alcance de usuario/operación.
3. API valida datos, permisos y todos los archivos antes de persistir la entidad. Los datos relacionados admitidos se incluyen en `creation_details`.
4. La creación, el cargo y los registros relacionados se confirman en una transacción PostgreSQL. Ante fallo se revierte la base y se intenta eliminar los objetos subidos. El almacenamiento externo utiliza compensación; su borrado puede fallar y requiere atención operativa.
5. En un pago manual, `payment_request` permite crear pago, comprobante y solicitud juntos. El comprobante es obligatorio para ese envío combinado y sus enlaces de lectura requieren autorización.

Referencias de interfaz actuales:

- App: `controllers/business/business_form_controller.dart`, `controllers/finance/purchase_checkout_controller.dart`, `services/base_service.dart` y `services/upload_preparation.dart`, dentro de `App/lib/`.
- Web: `components/Business/FormBussines.jsx`, `components/Business/BusinessManager.jsx`, `hooks/useEntityCreation.js` y `services/uploadPreparation.js`, dentro de `Web/src/`.
- Operaciones y compatibilidad de pagos: [guía financiera](10-finance-foundation.md).

### Cómo agregar o modificar un campo

Las restricciones y etiquetas de los campos de negocios conectados se modifican en `contracts/business/openapi.json` y se regeneran desde la raíz con `npm run contracts:generate`. Los límites de adjuntos se mantienen en `contracts/media/policy.json`. API conserva validaciones de autorización y campos administrativos fuera del contrato público.

Agregar un campo nuevo requiere definirlo en el contrato, conectar su valor en el estado/modelo, ubicar su control en las interfaces correspondientes y actualizar persistencia/migración cuando aplique. Los componentes actuales consumen restricciones y etiquetas comunes; la ubicación de campos, el orden de secciones y el resto del diseño siguen definidos por cada plataforma.

Los controles de texto, selección y valores simples pueden beneficiarse de esa definición. Mapas, cámara, selección de archivos y PaymentSheet requieren adaptadores de plataforma y una operación de API común. La API mantiene las validaciones y permisos aunque un campo se oculte o se valide en la interfaz.

El contrato de negocios genera Zod para API y validación ligera para Web, evitando incorporar el runtime de Zod al formulario. Dart utiliza validadores generados desde las mismas restricciones. El esquema de actualización parcial de API se deriva del esquema de creación generado. Las normalizaciones declaradas, como el sitio web sin protocolo, se aplican en sus adaptadores.

Para extender la generación a más entidades se conserva una fuente única por contrato. Las nuevas reglas que no admita el generador requieren ampliarlo explícitamente. JSON Schema describe datos y anotaciones; el orden de secciones y los controles personalizados necesitan metadatos de presentación adicionales. Referencias: [anotaciones de JSON Schema](https://json-schema.org/understanding-json-schema/reference/annotations), [conversión de Zod](https://zod.dev/json-schema).

### Compatibilidad y documentación

La App instalada puede seguir usando un contrato anterior después del despliegue de API. Los nuevos campos deben admitir clientes anteriores mediante opcionalidad, valores predeterminados o una transición de versión explícita. Cambiar un campo obligatorio exige revisar esa compatibilidad. Los formularios actuales se distribuyen con Web y el APK; agregar un archivo de metadatos no actualizaría por sí solo las aplicaciones instaladas.

Cada cambio de contrato debe incluir sus consumidores, regeneración cuando corresponda y documentación de uso en la misma entrega. El README raíz sirve de índice; esta guía describe responsabilidades; `docs/api/routes.md` y `docs/api/flows.md` describen las operaciones. Las guías deben explicar comportamiento y límites vigentes. Los resultados puntuales de auditorías o pruebas pertenecen a su ejecución/CI y el historial de cambios se consulta en Git.

Se prioriza:

* Separación de responsabilidades
* Trazabilidad de acciones
* Escalabilidad horizontal
* Consistencia de datos

---

## Módulos del sistema

### 1. Acceso

Responsable de la identidad, autenticación y autorización.

Incluye:

* Usuarios (users)
* Roles base (user, partner, admin, master)
* Permisos granulares
* Subroles (labels)

Responsabilidades:

* Definir qué puede hacer cada usuario
* Permitir configuración flexible de permisos
* Evitar lógica rígida basada únicamente en roles

Regla clave:
El backend valida permisos efectivos. `authMiddleware` combina `role_permissions` con los permisos de labels y los expone al middleware de autorización. Las rutas heredadas con `roleMiddleware` se traducen a políticas centrales.

---

### 2. Economía

Módulo central que gestiona la moneda Tinku y todas las operaciones financieras.

Incluye:

* Wallets
* Transacciones financieras
* Pagos externos
* Configuración económica
* Paquetes de retiro (cashout_packages)
* Auditoría

Responsabilidades:

* Registrar todos los movimientos económicos
* Garantizar que el saldo sea derivado de transacciones
* Controlar tanto la entrada como salida de dinero del sistema
* Permitir configuración dinámica mediante paquetes de compra y retiro (coin_packages, cashout_packages)
* Evitar manipulación directa de balances

Reglas clave:

* Toda operación económica genera una financial_transaction.
* Las operaciones externas de pago se registran en payments.
* Toda acción crítica genera un registro en audit_logs
* No existen cambios directos de saldo sin trazabilidad

---

### 3. Negocios

Gestiona la presencia de negocios dentro de la plataforma.

Incluye:

* Registro de negocios
* Reclamo de propiedad
* Validación por administradores

Responsabilidades:

* Permitir creación inicial (incluso sin dueño)
* Gestionar transferencia de propiedad
* Validar autenticidad mediante procesos administrativos

Flujo clave:
Creación → Reclamo → Validación → Asignación

---

### 4. Contenido

Encargado de todo lo que el usuario consume dentro de la aplicación.

Incluye:

* Productos
* Eventos
* Promociones (discounts)
* Impulsos (boosts)

Responsabilidades:

* Permitir monetización
* Generar interacciones económicas
* Servir como base de interacción del usuario

Relación con economía:
Cualquier acción sobre contenido puede generar financial_transactions.

---

### 5. Interacción

Gestiona la participación del usuario dentro del sistema.

Incluye:

* Reseñas
* Visitas y favoritos
* Reservas
* Notificaciones

Responsabilidades:

* Registrar comportamiento del usuario
* Generar engagement
* Servir como base para recompensas (tinkus)

Ejemplos:

* Comentar → genera recompensa
* Reservar evento → genera transacción

---

### 6. Transporte

Gestiona las líneas de transporte y su relación con entidades.

Incluye:

* Tipos de vehículo
* Líneas de transporte
* Rutas (puntos geográficos)
* Relación con entidades

Responsabilidades:

* Mostrar qué líneas pasan cerca de una entidad
* Mejorar la accesibilidad para el usuario
* Permitir filtrado y descubrimiento por ubicación
* Proveer información pública sobre accesibilidad a negocios y eventos

Estado actual:

* Asociación manual por parte del administrador o creador

Evolución futura:

* Cálculo automático basado en geolocalización
* Uso de consultas espaciales (PostGIS)

---

### 7. Turismo

Extiende el sistema para incluir puntos de interés no comerciales.

Incluye:

* Lugares turísticos
* Etiquetas
* Relación entre lugares y etiquetas

Responsabilidades:

* Enriquecer contenido del sistema
* Permitir categorización flexible

---

### 8. Monetización

Gestiona ingresos y modelos de negocio adicionales.

Incluye:

* Suscripciones
* Paquetes de compra de monedas (coin_packages)
* Paquetes de retiro de monedas (cashout_packages)

Responsabilidades:

* Generar ingresos recurrentes
* Facilitar adquisición de Tinkus

---

### 9. Soporte y Metadatos

Información complementaria para entidades.

Incluye:

* Redes sociales
* Horarios
* Certificaciones
* Puntos físicos
* Media (imágenes y videos asociados a entidades)

Responsabilidades:

* Completar la información de negocios
* Mejorar experiencia del usuario

---

## Relación entre módulos

### Flujo principal del usuario

users → contenido (businesses/events/products) → interacción → financial_transactions → wallets

### Flujo económico

payments / acciones del sistema → financial_transactions → wallets → audit_logs

En la implementación actual, varios flujos económicos pasan por RPC: `approve_payment_request`, `perform_tinku_spend`, `create_business_with_charge`, `create_event_with_charge`, `create_discount_with_charge`, `create_boost_with_charge` y `create_reservation_with_payment`.

### Flujo administrativo

admin/master → permisos/configuración → impacto en contenido/economía → audit_logs

### Flujo de transporte

entidad (business/event/place) → relación transporte → visualización para usuario

---

## Principios de diseño

1. Separación de responsabilidades
   Cada módulo tiene un propósito claro y limitado.

2. Trazabilidad
   Toda acción relevante queda registrada.

3. Configuración dinámica
   El sistema evita valores hardcodeados.

4. Escalabilidad
   La arquitectura permite agregar nuevas funcionalidades sin romper las existentes.

5. Consistencia
   Los datos críticos (especialmente económicos) tienen una única fuente de verdad.

6. Auditoría transversal  
   Todas las acciones críticas, tanto económicas como administrativas, deben registrarse en audit_logs.

