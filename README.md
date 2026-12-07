# Petunia Papelería POS

**Versión:** 1.0.0 · **Plataforma de distribución:** Windows x64 · **Tipo:** aplicación de escritorio para una sola computadora.

Sistema de punto de venta para una papelería. Gestiona usuarios, productos y servicios, inventario, proveedores, compras, ventas, jornadas de caja, operaciones posteriores a la venta, reportes y comprobantes. Su información operativa se guarda en una base de datos **SQLite local** y no requiere un servidor para las operaciones habituales.

> **Estado de entrega (7 de diciembre de 2026):** `npm run typecheck` finalizó sin errores según las pruebas realizadas; se generó `dist-installer/Papelería POS-Setup-1.0.0-x64.exe`; la instalación reportada terminó correctamente y la aplicación instalada mostró el inicio de sesión de un Administrador ya registrado. No se han confirmado todavía mediante pruebas documentadas todos los flujos de venta/caja, una instalación en un equipo completamente limpio, una actualización sobre una versión anterior ni la restauración desde la interfaz.

## 1. Tecnologías

- **Escritorio:** Electron y electron-builder (instalador NSIS para Windows x64).
- **Interfaz:** Vue 3, TypeScript, Vite/electron-vite y SCSS.
- **Persistencia:** SQLite local mediante `DatabaseSync` de `node:sqlite`.
- **Comunicación:** IPC de Electron con métodos controlados publicados mediante `preload` como `window.posAPI`.
- **Contraseñas:** derivación `scrypt`; gestión de roles y autorizaciones administrativas.

> Este proyecto es **independiente de SIIP Salamanca**. No emplea PostgreSQL, Firestore ni backend remoto para su base de datos principal. Una propuesta temprana contempló Tauri, pero el proyecto que se distribuye está desarrollado con Electron.

## 2. Instalación

1. Ejecutar `Papelería POS-Setup-1.0.0-x64.exe` en Windows x64.
2. Completar las indicaciones del instalador.
3. Abrir la aplicación instalada.
4. Si no existe un Administrador en la base local, completar el registro del primer Administrador.
5. Si ya existe, iniciar sesión con el usuario y la contraseña correspondientes.

La aplicación y su base de datos se almacenan por separado. La ruta lógica de SQLite es:

```ts
join(app.getPath('userData'), 'data', 'papeleria.db')
```

En Windows se encuentra normalmente bajo `%APPDATA%/<nombre-de-la-aplicación>/data/papeleria.db`. **No se debe editar, reemplazar ni eliminar manualmente el archivo mientras la aplicación está abierta.** La carpeta precisa depende de la identidad configurada para Electron.

Cada equipo y perfil de Windows mantiene sus propios datos. **No existe sincronización entre computadoras.** Las actualizaciones deberían conservar la base cuando se mantiene la ruta de `userData`, pero este escenario debe validarse con pruebas de actualización.

## 3. Desarrollo

Desde la raíz del proyecto:

```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run dist:win
```

- `dev`: inicia el entorno de desarrollo de Electron y Vue.
- `typecheck`: revisa los tipos del proyecto.
- `build`: compila los recursos de producción.
- `dist:win`: genera el paquete de Windows, conforme al script existente en `package.json`.

**Salida observada:** `dist-installer/Papelería POS-Setup-1.0.0-x64.exe`. La carpeta `dist-installer/win-unpacked/` contiene una versión sin instalación; los archivos `*.nsis.7z`, `builder-effective-config.yaml` y `latest.yml` son artefactos auxiliares, no el instalador para el usuario final.

## 4. Arquitectura y estructura

```text
src/
  main/
    database/
      index.ts                       # inicialización, ruta y control de conexión
      migrations/001_inicial.sql    # esquema inicial
    modules/
      auth/                          # login y sesiones
      usuarios/                      # usuarios, roles y autorizaciones
      cancelaciones/
      devoluciones/
      auditoria/
      reportes-financieros/
      reportes-operativos/
      tickets/
      security/
      ...                            # catálogo, inventario, compras y caja
  preload/
    index.ts                         # ventana segura de métodos IPC
  renderer/src/
    components/
    composables/
    services/
    types/
    views/
    App.vue
```

El proceso principal controla SQLite y las operaciones; el renderer muestra la interfaz; el preload expone métodos delimitados en `window.posAPI`. Los canales IPC deben validar permisos y datos desde el proceso principal, aunque el renderer también oculte controles.

## 5. Funcionalidades y reglas de negocio

| Módulo | Alcance trabajado |
|---|---|
| Acceso | Primer Administrador, inicio/cierre de sesión, cambio de rol y recuperación/cambio de contraseña. |
| Usuarios | Administrador y Cajero; un usuario puede tener ambos roles; autorización administrativa puntual. |
| Catálogo | Productos y servicios, códigos, precios y presentaciones por unidad/paquete/caja. |
| Inventario | Existencias, stock mínimo, movimientos y ajustes autorizados; prohibición de stock negativo en ventas. |
| Compras | Proveedores, compras y recepciones; actualización de costos por promedio ponderado. |
| Ventas | Carrito, efectivo, tarjeta y transferencia; cálculo de recibido y cambio. |
| Caja | Apertura, cierre, arqueo, jornadas y movimientos manuales de aportación/retiro. |
| Posventa | Cancelación total y devolución parcial, con reglas de reingreso al inventario, autorizaciones y auditoría. |
| Reportes | Reportes financieros y operativos por periodo; productos vendidos, márgenes, existencias y compras por proveedor. |
| Tickets | Consulta de comprobantes y opciones configurables para impresión y vista previa. |
| Código de barras | Lectura opcional, configurable. |
| Configuración | Nombre comercial, razón social, contacto, dirección, encabezado/pie del ticket y apariencia. |
| Auditoría | Seguimiento de operaciones sensibles, autorizaciones y consulta administrativa. |
| Respaldo | Generación de respaldo desde la aplicación; la restauración desde la interfaz no se declara completada. |

El comprobante de venta **no es un CFDI ni reemplaza la facturación fiscal**. El alcance actual de configuración comercial no incluye RFC.

### Reglas centrales

1. No permitir ventas que dejen existencias negativas.
2. Calcular costos mediante promedio ponderado.
3. Controlar permisos con un **rol activo**: `ADMINISTRADOR` o `CAJERO`.
4. Para pasar al rol Administrador se verifica la contraseña; una autorización puntual no modifica permanentemente el rol del Cajero.
5. Registrar operaciones sensibles con trazabilidad y motivo cuando corresponda.
6. Mantener la información en una **sola computadora**; no utilizar SQLite compartido como base multi-caja en red.

## 6. SQLite: versión e integridad

- Archivo persistente: `papeleria.db` bajo `userData/data`.
- Migración inicial: `001_inicial.sql`; esquema documentado de **22 tablas**.
- La migración inicial se ejecuta únicamente sobre una base sin esquema ni tablas de negocio.
- Se consulta `PRAGMA user_version` y se admite actualmente la versión **1**.
- Se verifica `PRAGMA quick_check` y `PRAGMA foreign_key_check`.
- Se habilitan claves foráneas, tiempo de espera por bloqueos y modo WAL.

Las futuras modificaciones del esquema requieren migraciones incrementales y respaldo previo. No se debe restablecer la base existente para aplicar actualizaciones.

## 7. Seguridad y respaldos

Las contraseñas no deben registrarse en auditoría, logs o capturas. Las operaciones administrativas sensibles se validan en el proceso principal. Se han trabajado protecciones por intentos de autorización y verificaciones de vigencia para operaciones críticas; deben mantenerse bajo pruebas de regresión.

Para hacer un respaldo, usar la opción de respaldo de la aplicación y almacenar el archivo en una ubicación externa segura. **No copiar solamente `papeleria.db` mientras la aplicación está funcionando en modo WAL**, porque puede haber transacciones en archivos auxiliares. Para una recuperación real se necesita un procedimiento de restauración validado; no sobrescribir archivos manualmente sin verificar integridad y cerrar completamente Electron.

La configuración visual/comercial usa `localStorage` en el renderer; su persistencia es distinta de SQLite, por lo que un respaldo de la base no garantiza incluir esas preferencias.

## 8. Resumen de sesiones / etapas

| Etapa | Trabajo realizado o abordado |
|---|---|
| 1–3 | Requisitos de la papelería, reglas operativas, estructura inicial y transición de la propuesta Tauri a Electron. |
| 4 | Base SQLite local, modelo de datos y migración inicial. |
| 5–12 | Configuración inicial, autenticación, roles, administración, catálogo, inventario, proveedores y compras (agrupación histórica aproximada). |
| 13 | Carrito, cobros y registro de ventas. |
| 14–15 | Jornadas, apertura/cierre, control y arqueo de caja. |
| 16 | Cancelación de ventas con autorización y auditoría. |
| 17 | Devoluciones parciales y reintegro opcional de inventario. |
| 18 | Reportes financieros y trabajo de presentación visual. |
| 19 | Configuración del negocio, preferencias y apariencia; sin RFC/CFDI. |
| 20 | Tickets, vista previa y preparación de impresión configurable. |
| 21 | Captura opcional mediante lector de códigos de barras. |
| 22 | Reportes operativos y existencias bajas. |
| 23 | Consulta de auditoría y autorizaciones. |
| 24 | Refuerzo de seguridad, sesiones y autorizaciones administrativas. |
| 25 | Mejoras de experiencia de venta, atajos, estados de operación y accesibilidad. |
| 26 | Tipado y correcciones, revisión de SQLite persistente, pruebas de integridad/respaldo, compilación e instalador NSIS para Windows x64. |

Esta tabla resume sesiones de trabajo; no es un historial exacto de commits ni acredita por sí sola pruebas funcionales de cada módulo.

## 9. Validación de la versión 1.0.0

**Confirmado hasta ahora:** `npm run typecheck` sin errores; generación del instalador Windows; instalación sin incidentes informados; aplicación instalada mostrando el login del Administrador previo (evidencia de reutilización de la base en ese entorno).

**A verificar antes de entrega general:** primera ejecución en perfil/equipo limpio; inicio y cierre de sesión; alta y persistencia de producto; venta y actualización del inventario; caja y arqueo; cancelación/devolución; reportes y tickets; respaldo y restauración; dispositivos físicos; actualización y desinstalación sin pérdida de datos.

## 10. Control de versiones

Antes de registrar los cambios, confirmar que `.gitignore` excluye instaladores y artefactos generados, bases locales, archivos `-wal`/`-shm` y respaldos con datos reales.

```bash
git status
git add README.md MANUAL_USUARIO.md
git add <archivos-de-codigo-revisados>
git commit -m "docs(pos): documentar version 1.0.0 y etapa 26"
```

Sustituir `<archivos-de-codigo-revisados>` por rutas reales; no ejecutar literalmente esa línea. Para subir cambios, `git push` si hay remoto configurado.

## 11. Alcance y limitaciones

La versión está diseñada para **una computadora** y operación local. No incluye sincronización de sucursales, servidor central ni facturación CFDI. La impresión y el lector dependen de hardware compatible y configuración; no se consideran probados hasta verificar dispositivos reales. La restauración integrada y las migraciones futuras deben completarse y validarse antes de depender de ellas para continuidad operativa.
