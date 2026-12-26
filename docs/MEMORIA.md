# Memoria técnica de KronoGit

Qué se ha construido, por qué se hizo así y qué falta. Dirigida a quien mantenga el proyecto.
Actualizada el 26 de diciembre de 2026, versión 0.3.0.

## Estado

| Área | Estado |
|---|---|
| App en Windows 11 | Funciona |
| App en macOS (Apple Silicon) | Funciona; inicio de sesión en GitHub comprobado |
| Instalador de Windows `.exe` | Se genera; falta probar la instalación |
| Instaladores de macOS y Linux | Los compila GitHub Actions; sin probar |
| Menú del clic derecho | Instalado en Windows; sin probar en macOS y Linux |
| Marcas del Explorador | Funcionan en Windows 11 |
| Pruebas automáticas | Frontend (13) y backend (18), correctas en macOS; marcas del Explorador (2) en Windows |

## Qué se aplicó

1. **Base.** App Tauri 2 con React, grafo de commits, commit por archivos, diffs, sincronización, auto-stash, clonado y CI/CD de GitHub y Azure DevOps.
2. **Cuentas.** Inicio y cierre de sesión en GitHub, Azure DevOps (por organización) y GitLab (gitlab.com o servidor propio).
3. **Selector de rama.** Botón visible en la barra superior, con buscador, y acceso directo en la barra lateral.
4. **Krono.** Mascota en SVG con cuatro estados y microanimaciones que respetan la opción de reducir movimiento.
5. **Tema claro y oscuro.** Se recuerda y se aplica a la vez en todas las ventanas.
6. **Arquitectura limpia.** Backend y frontend en capas, con una prueba que vigila las dependencias. Sustituye a la estructura de carpetas del documento inicial.
7. **Inspector de archivos.** Diferencias, autoría e historial, en el panel o en una ventana aparte, en una columna o lado a lado.
8. **Paneles redimensionables.** Cinco separadores que se arrastran, funcionan con teclado y recuerdan su tamaño.

9. **Versionado desde las carpetas.** Submenú KronoGit y una ventana sin vocabulario de Git para guardar, recuperar y compartir.
10. **Marcas en el Explorador.** Extensión de shell en `src-tauri/shell-overlay/`.
11. **Ayuda animada.** Recorrido por la aplicación y guía de GitFlow.
12. **Azure DevOps como una sola sesión.** Lista los repositorios de cada organización y cierra todas a la vez.
13. **Visor ampliable.** **Expandir** usa toda la ventana; Esc o la X de la ventana lo reducen.
14. **Instaladores.** NSIS, DMG, DEB, RPM y AppImage, publicados al subir una etiqueta `v*`.

Versión 0.3.0:

15. **Inicio de sesión en GitHub en macOS.** Ya no se queda esperando y la cuenta aparece en la lista.
16. **Comparación lado a lado por defecto.** Cada columna dice qué versión es («En Git - 01b77f0», «Tu archivo») y se resalta el tramo exacto que cambió.
17. **Botón Vista.** Panel animado para elegir lado a lado o una columna, el resaltado de palabras y el ajuste de líneas largas.
18. **Acciones sobre la selección.** Selección múltiple como en Finder, barra de acciones y clic derecho para incluir, sacar del commit, hacer stash de esos archivos o añadirlos al `.gitignore`.
19. **Abrir en Finder o el Explorador.** Clic derecho en un repositorio o en un archivo.
20. **Aviso de versiones nuevas.** Botón en la barra superior y búsqueda manual en **Acerca de**.
21. **Nueva versión desde la app.** Crear una etiqueta anotada y subirla; el workflow publica la release sin borrador.

## Decisiones

### Leer con libgit2, escribir con el CLI de `git`
La especificación pedía `git2` también para escribir. Se descartó porque libgit2 ignora los hooks, la firma de commits y los filtros de Git LFS. La autoría y el historial por archivo también usan el CLI: el blame de libgit2 no ve los cambios sin confirmar.

### Sincronizar nunca deja el repositorio a medias
Hace fetch, después fast-forward o rebase, y por último push. Si el rebase tiene conflictos, se aborta. El push respeta `push.default`, lo que evita subir por error a una rama con otro nombre.

### Las credenciales no son de KronoGit
Se obtienen con `git credential` y Git Credential Manager (GCM). El token se queda en Rust, en memoria, y solo se envía a los hosts permitidos en `host_client.rs`. Consultar CI/CD nunca abre ventanas de inicio de sesión.

GCM no sabe listar las sesiones de Azure DevOps ni de GitLab. Por eso la app recuerda los nombres y, en Windows, detecta las organizaciones de Azure con `cmdkey`.

### Cada ventana con sus permisos
Las ventanas de archivo (`diff-*`) tienen permisos propios y más limitados en `capabilities/diff.json`.

### Recuperar crea una copia
Quien no conoce Git no debe poder perder trabajo: la versión antigua se escribe junto al archivo actual. Guardar tampoco permite convertir en proyecto la carpeta personal ni una unidad entera.

### Las marcas no hacen esperar al Explorador
La extensión consulta `git` en segundo plano y con `--no-optional-locks`, y ningún pánico cruza COM. Se instala en *Program Files* porque la cargan todos los usuarios. Windows admite pocos iconos superpuestos: los nombres empiezan con espacios para quedar primeros.

### Avisar de actualizaciones, no instalarlas
El plugin de actualización de Tauri exige firmar cada versión con una clave propia. Mientras los instaladores no estén firmados, la app solo consulta las releases de GitHub, incluidas las *prereleases*, y abre la página de descarga. Por eso el workflow ya no deja borradores: una release en borrador no la ve nadie.

### Licencia MIT
Elegida el 22 de diciembre de 2026 para facilitar que otros usen y adapten KronoGit conservando la autoría.

## Errores encontrados y su lección

| Síntoma | Causa | Solución |
|---|---|---|
| El auto-stash no se llevaba los archivos nuevos | `GIT_LITERAL_PATHSPECS` rompe `git stash -u`, que usa pathspecs mágicos por dentro | Definirla solo al incluir o excluir archivos y al leer el historial |
| Rutas con tildes o eñes ilegibles en la autoría | Git escapa esos nombres por defecto | `core.quotePath=false` |
| Los conflictos no aparecían en el mensaje de error | Git los escribe en stdout, no en stderr | Los errores incluyen las dos salidas |
| El instalador de las marcas abría ventanas sin parar | Buscaba el grupo `Administrators`, que se traduce en cada idioma | Comprobar el rol por identificador y relanzar una sola vez |
| El inicio de sesión no mostraba ventana | `GCM_INTERACTIVE=never` heredado del entorno | Quitarlo cuando el usuario pide iniciar sesión |
| Pruebas que fallaban según la máquina | `core.autocrlf` cambia los finales de línea | `.gitattributes` con `* -text` en los repositorios de prueba |
| El historial se desbordaba con el panel estrecho | Columnas de ancho fijo | Autor y fecha se ocultan según el ancho |
| En macOS, el inicio de sesión en GitHub no terminaba nunca | La ventana de GCM no se cierra tras el login en el navegador | `GCM_GUI_PROMPT=false` y `GCM_GITHUB_AUTHMODES=browser` en macOS |
| La cuenta de GitHub no aparecía tras iniciar sesión | Sin terminal, GCM escribe `github list` por stderr | Leer stderr si stdout llega vacío, quedándose solo con nombres de usuario válidos |
| La comparación seguía en una columna tras cambiar el valor por defecto | `useStored` guarda el valor inicial la primera vez | Guardar las preferencias con otra clave (`diff.prefs`) |

## Límites conocidos

Los atajos deliberados están marcados con `shortcut:` en el código.

- **Marcas del Explorador:** pueden tardar unos segundos en actualizarse; un archivo borrado solo marca su carpeta.
- **Versiones de una subcarpeta:** la ventana sencilla lista las de todo el proyecto.
- **Azure DevOps:** una organización nueva hay que escribirla una vez.
- **Cambios externos:** la app se recarga al enfocar la ventana y tras cada acción; no vigila los archivos.
- **Grafo:** a partir del carril 20 se recorta.
- **SSH:** no pide passphrase ni confirma hosts nuevos; falla con un error.
- **Archivos grandes:** diffs y autoría muestran hasta 5000 líneas, y el historial de un archivo, hasta 300 commits.
- **Varias cuentas de GitHub:** CI/CD puede quedarse sin credencial, porque GCM necesitaría preguntar cuál usar.
- **Resaltado de palabras:** marca un solo tramo por línea y solo en la vista lado a lado.
- **Abrir en la carpeta (Linux):** abre la carpeta, pero no selecciona el archivo.
- **Actualizaciones:** solo avisa; descargar e instalar sigue siendo manual.
- **Rendimiento:** cada operación de red, escritura o autoría lanza procesos `git`. Si arrancan lentos en el equipo, se nota.

## Pendiente

**Por validar**

- Inicio de sesión completo en cada host con cuentas reales
- Logs de GitHub Actions y toda la integración con Azure Pipelines, con sesión iniciada
- Conexión por SSH
- Instaladores de los tres sistemas en equipos limpios
- Menú del clic derecho en macOS y Linux
- Repositorios grandes

**Sin implementar**

- Crear, borrar y fusionar ramas
- Descartar cambios y resolver conflictos dentro de la app
- Pipelines de GitLab y Bitbucket
- Comparar dos ramas o commits cualesquiera
- Firma digital de los instaladores
- Marcas de estado en macOS y Linux

## Guía para cambios frecuentes

| Quiero… | Dónde |
|---|---|
| Añadir una operación de Git | Puerto en `application/ports.rs`, adaptador en `infrastructure/`, comando en `commands.rs` y registro en `lib.rs`. En el frontend, `application/ports.ts` e `infrastructure/tauri.ts` |
| Añadir CI/CD de otro host | Fábrica en `src/infrastructure/hosts/` y su API en `credential_urls`, en `host_client.rs` |
| Cambiar colores | Variables al inicio de `src/presentation/index.css`, para los dos temas |
| Cambiar a Krono | `src/presentation/components/Mascot.tsx`; sus animaciones están en `index.css` |

La imagen `docs/img/banner.svg` es una copia de Krono: si cambia el componente, hay que actualizarla a mano.
