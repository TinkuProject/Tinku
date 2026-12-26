# Contratos compartidos

`public-links/policy.json` define tipos de ficha, rutas, esquema nativo, paquete
Android y huellas públicas de firma. Su generador combina `config/domains.json`
y produce constantes para API/App/Web y `assetlinks.json`. Ver
[enlaces públicos y QR](../docs/public-links.md).

Los contratos definen datos y restricciones que consumen API, App y Web. Cada proyecto conserva su estructura interna y sus componentes de interfaz. Los archivos generados se incluyen en Git para que los builds y releases usen las mismas definiciones sin instalar herramientas de generación en producción.

## Fuentes y consumidores

| Fuente | Generación | Consumo actual |
|---|---|---|
| `finance/openapi.json` | Esquemas/tipos TypeScript, modelos Dart y utilidades JavaScript. | Enums financieros, condiciones de compra y presentación de estados. |
| `business/openapi.json` | Esquemas Zod para API, entrada de negocio y validadores Dart, validación ligera y metadatos JavaScript. | Creación/edición de negocios, categorías, coordenadas, restricciones y etiquetas de los campos existentes. |
| `media/policy.json` | Constantes TypeScript, Dart y JavaScript. | Preparación de adjuntos, límites de carga, compresión y selectores de archivos. |
| `guides/catalog.json` | Catálogos Dart y JavaScript. | Recorridos por módulos, textos, variantes por plataforma/rol e identificadores de pasos. |
| `analytics/policy.json` | Constantes TypeScript, Dart y JavaScript. | Períodos, acciones, etiquetas y aclaraciones de las estadísticas por negocio en API/App/Web. |
| `access/policy.json` | Roles/catálogo TypeScript, catálogo JavaScript y enum/catálogo Dart. | Roles, capacidades delegables de registradores, concesión base, valores iniciales y etiquetas de estados. |

## Generación

Desde la raíz del monorepo:

```bash
npm run contracts:generate
npm run contracts:check
```

`generate.cjs` coordina los generadores de cada dominio y `lib/output.cjs` escribe o compara sus salidas. La generación utiliza Node.js sin dependencias externas. `--check` falla si falta una salida o difiere de la fuente; CI lo ejecuta antes de seleccionar los jobs por componente. Un cambio en `contracts/` activa las verificaciones de API, App y Web.

Se editan las fuentes y, cuando se amplía una capacidad, su generador o plantilla. No se editan ni se formatean por separado los archivos marcados como generados: se regeneran y se incluyen sus cambios en la misma entrega.

## Negocios

`BusinessCreateInput` define los campos públicos de entrada. Sus esquemas generados reemplazan la definición manual de creación en `Api/src/validation/businesses.validation.ts`; la actualización parcial se deriva del mismo esquema. Los permisos y campos administrativos siguen definidos por API. `BusinessLocation` también alimenta el esquema de coordenadas compartido de API.

En App, `BusinessModel` conserva la lectura de respuestas y su compatibilidad con formatos anteriores. Su serialización de los campos de entrada utiliza el DTO generado. Los widgets existentes y `BusinessFormController` utilizan los validadores generados antes de enviar datos o subir archivos.

En Web, `businessInputFromForm` normaliza y valida los datos para creación y edición. Las restricciones, coordenadas y expresiones de validación provienen del contrato; la salida JavaScript no incorpora Zod al bundle del formulario. Los componentes actuales leen obligatoriedad, longitudes y etiquetas desde `BUSINESS_FIELDS` y mantienen su HTML, clases CSS y distribución.

La normalización HTTP(S) de `website` conserva la admisión de dominios sin protocolo y su longitud se valida después de normalizarlo. Los formularios recortan textos y convierten entradas opcionales vacías a valores nulos. La descripción debe contener texto. Las longitudes de NIT, teléfono, correo y sitio web están alineadas con las columnas actuales de `businesses`; API vuelve a validar todas las entradas y el contenido real de los archivos.

Los generadores de negocios soportan los tipos utilizados actualmente: textos, números, enteros, enums y objetos referenciados; límites numéricos/de longitud, patrón de correo, URL y la normalización declarada. Los keywords no soportados producen un error de generación. Las etiquetas `x-labels.app` y `x-labels.web` permiten conservar diferencias de presentación entre plataformas.

## Adjuntos

La política distingue el archivo original que un cliente puede preparar del archivo que API acepta recibir. Actualmente una imagen original de hasta 20 MiB se comprime y debe quedar dentro del límite de entrada a API de 5 MiB. Los límites generales son 6 archivos y 60 MiB por solicitud, 10 MiB por PDF y 50 MiB por video. Los contextos `payment` y `user` admiten un archivo por envío; el pago manual combinado exige su comprobante.

Los MIME admitidos por API y Web, las extensiones que puede preparar Flutter, dimensiones y calidades se definen en `media/policy.json`. Flutter y el navegador conservan sus implementaciones de compresión y selección de archivos. HEIC/HEIF se declaran como originales para el adaptador nativo; no se ofrecen como originales del adaptador Web. API detecta el tipo real de los bytes y aplica sus límites independientemente de lo declarado por el cliente.

El contexto `marketplace_order_evidence` admite una sola imagen y declara `requiredForReady: false`: es opcional tanto para retiro en tienda como en almacén. `mediaTypes` restringe el tipo en los adaptadores y API verifica los bytes de nuevo. Los permisos, almacenamiento privado, inmutabilidad y transición del pedido se resuelven en API; ver [retiro y constancia](../Api/docs/11-marketplace-pickup.md).

`registration_photo` admite hasta seis imágenes de presentación y
`registration_evidence` un documento por envío (imagen/PDF). Las fotos se preparan
para publicación; la evidencia se almacena privada, con lectura autorizada y URL
temporal. El flujo admite hasta diez documentos distintos por ficha y deduplica
reintentos por la huella del archivo procesado.

## Acceso y registradores

`access/policy.json` mantiene roles y capacidades de captación comunes a los tres
proyectos. `core/enums.dart` reexporta el enum generado; API deriva `USER_ROLES` del
catálogo. La autorización se resuelve en API y las asignaciones concretas permanecen
en PostgreSQL. El contrato no concede permisos por mostrar un control en pantalla.

Agregar un rol exige una migración del enum PostgreSQL antes de usarlo. Agregar una
capacidad exige conectarla a los servicios y actualizar la lista permitida en una
migración nueva; regenerar un catálogo por sí solo no implementa autorización.
Ver [reglas de registradores](../docs/registrar-permissions.md).

`Api/src/config/media.config.ts`, el middleware de carga y `fileProcessor` consumen la política generada. `UploadPreparation`/`StorageService` en App y `prepareUploadFiles`/`storageService` en Web la usan para preparar cargas nuevas y adjuntos de entidades existentes. El proxy Nginx sigue teniendo configuración propia: debe permitir el tamaño total admitido por API.

## Cambiar restricciones o agregar campos

Para cambiar una longitud, obligatoriedad, etiqueta o límite de adjuntos existente, modificar su fuente, regenerar y revisar los consumidores. Las etiquetas y restricciones de los campos conectados se actualizan desde sus metadatos. Cambiar MIME o formato de salida puede requerir adaptar el soporte del decodificador/codificador de cada plataforma.

Un campo nuevo todavía requiere conectar su valor, ubicar su control en las interfaces correspondientes y actualizar persistencia/migración cuando aplique. Los contratos actuales no generan layouts, todos los modelos de respuesta ni todos los clientes REST. Las diferencias de usuario y administrador se conservan y API valida los permisos. Las aplicaciones instaladas requieren compatibilidad con el contrato anterior y una actualización cuando corresponda.

La documentación funcional se actualiza junto con cada cambio; Git y CI conservan el historial y los resultados de las ejecuciones. Ver la [arquitectura del monorepo](../Api/docs/01-architecture.md#formularios-y-mantenimiento-en-el-monorepo) y las [operaciones financieras](../Api/docs/10-finance-foundation.md).

## Recorridos interactivos

`guides/catalog.json` centraliza los textos, versiones, roles de presentación y secuencias de los recorridos. En la variante App, `entryScreens` identifica las secciones principales del módulo, `version` permite renovar su progreso sin afectar a Web y `unavailableBody` explica por qué un paso no puede mostrarse con los datos actuales. Las pantallas y los objetivos son identificadores semánticos; sus rutas, claves Flutter y selectores HTML se conectan en cada cliente. El generador valida los identificadores y emite `App/lib/models/guides_catalog.dart` y `Web/src/generated/guides-catalog.js`. El catálogo presenta contenido; la API conserva la autorización. Ver [arquitectura y mantenimiento de las guías](../docs/guided-tours.md).

## Pruebas de regresión

`business/fixtures.json` contiene los mismos casos válidos e inválidos para API, Web y App: límites de columnas, campos obligatorios/opcionales, correo, URL y coordenadas. API ejecuta los casos contra Zod y contra el validador JavaScript real de Web; Flutter los ejecuta contra el validador Dart. Al cambiar una regla de forma intencional, se actualizan sus casos esperados junto con la fuente.

Desde la raíz:

```bash
npm --prefix Api test
npm --prefix Api run test:database
npm --prefix Web test
cd App
flutter test
```

`test:database` necesita PostgreSQL local y permiso para crear una base temporal. Reconstruye el esquema y aplica las migraciones 0030 a 0036 exclusivamente en esa base, ejecuta las suites de integración y la elimina al terminar. Incluye las rutas reales de creación, lectura, edición, moderación y baja de negocios, además de archivos, duplicados, concurrencia, permisos, constancias previas al retiro y flujos económicos. No migra la base de desarrollo existente.

Las pruebas de adjuntos de Web y Flutter utilizan adaptadores de compresión simulados para comprobar límites, errores y preparación de solicitudes; las de API procesan imágenes reales con Sharp y simulan el almacenamiento remoto. Los tests de widgets de negocios comprueban etiquetas, orden, validación y adaptación a 320 px con texto al 200 %. CI ejecuta las suites correspondientes a cada proyecto. La interacción con Firebase/Stripe reales, el proxy del VPS y la cámara de un dispositivo requiere validación en esos entornos.
