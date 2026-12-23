# Memoria técnica de KronoGit

Qué se ha construido, por qué se hizo así y qué falta. Dirigida a quien mantenga el proyecto.
Actualizada el 22 de diciembre de 2026, versión 0.1.0.

## Estado

| Área | Estado |
|---|---|
| App en Windows 11 | Funciona; probada con repositorios de demostración |
| Instaladores `.exe` y `.msi` | Se generan; falta probar la instalación |
| Instalador `.dmg` | Configurado; hay que compilarlo en un Mac |
| Pruebas automáticas | 13 de Rust y 8 del frontend, todas correctas |

## Qué se aplicó

1. **Base.** App Tauri 2 con React, grafo de commits, commit por archivos, diffs, sincronización, auto-stash, clonado y CI/CD de GitHub y Azure DevOps.
2. **Cuentas.** Inicio y cierre de sesión en GitHub, Azure DevOps (por organización) y GitLab (gitlab.com o servidor propio).
3. **Selector de rama.** Botón visible en la barra superior, con buscador, y acceso directo en la barra lateral.
4. **Krono.** Mascota en SVG con cuatro estados y microanimaciones que respetan la opción de reducir movimiento.
5. **Tema claro y oscuro.** Se recuerda y se aplica a la vez en todas las ventanas.
6. **Arquitectura limpia.** Backend y frontend en capas, con una prueba que vigila las dependencias. Sustituye a la estructura de carpetas del documento inicial.
7. **Inspector de archivos.** Diferencias, autoría e historial, en el panel o en una ventana aparte, en una columna o lado a lado.
8. **Paneles redimensionables.** Cinco separadores que se arrastran, funcionan con teclado y recuerdan su tamaño.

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

### Licencia MIT
Elegida el 22 de diciembre de 2026 para facilitar que otros usen y adapten KronoGit conservando la autoría.

## Errores encontrados y su lección

| Síntoma | Causa | Solución |
|---|---|---|
| El auto-stash no se llevaba los archivos nuevos | `GIT_LITERAL_PATHSPECS` rompe `git stash -u`, que usa pathspecs mágicos por dentro | Definirla solo al incluir o excluir archivos y al leer el historial |
| Rutas con tildes o eñes ilegibles en la autoría | Git escapa esos nombres por defecto | `core.quotePath=false` |
| Los conflictos no aparecían en el mensaje de error | Git los escribe en stdout, no en stderr | Los errores incluyen las dos salidas |
| Pruebas que fallaban según la máquina | `core.autocrlf` cambia los finales de línea | `.gitattributes` con `* -text` en los repositorios de prueba |
| El historial se desbordaba con el panel estrecho | Columnas de ancho fijo | Autor y fecha se ocultan según el ancho |

## Límites conocidos

Los atajos deliberados están marcados con `shortcut:` en el código.

- **Cambios externos:** la app se recarga al enfocar la ventana y tras cada acción; no vigila los archivos.
- **Grafo:** a partir del carril 20 se recorta.
- **SSH:** no pide passphrase ni confirma hosts nuevos; falla con un error.
- **Archivos grandes:** diffs y autoría muestran hasta 5000 líneas, y el historial de un archivo, hasta 300 commits.
- **Varias cuentas de GitHub:** CI/CD puede quedarse sin credencial, porque GCM necesitaría preguntar cuál usar.
- **Rendimiento:** cada operación de red, escritura o autoría lanza procesos `git`. Si arrancan lentos en el equipo, se nota.

## Pendiente

**Por validar**

- Inicio de sesión completo en cada host con cuentas reales
- Logs de GitHub Actions y toda la integración con Azure Pipelines, con sesión iniciada
- Conexión por SSH
- Repositorios grandes

**Sin implementar**

- Crear, borrar y fusionar ramas
- Descartar cambios y resolver conflictos dentro de la app
- Pipelines de GitLab y Bitbucket
- Comparar dos ramas o commits cualesquiera
- Firma digital de los instaladores

## Guía para cambios frecuentes

| Quiero… | Dónde |
|---|---|
| Añadir una operación de Git | Puerto en `application/ports.rs`, adaptador en `infrastructure/`, comando en `commands.rs` y registro en `lib.rs`. En el frontend, `application/ports.ts` e `infrastructure/tauri.ts` |
| Añadir CI/CD de otro host | Fábrica en `src/infrastructure/hosts/` y su API en `credential_urls`, en `host_client.rs` |
| Cambiar colores | Variables al inicio de `src/presentation/index.css`, para los dos temas |
| Cambiar a Krono | `src/presentation/components/Mascot.tsx`; sus animaciones están en `index.css` |

La imagen `docs/img/banner.svg` es una copia de Krono: si cambia el componente, hay que actualizarla a mano.
