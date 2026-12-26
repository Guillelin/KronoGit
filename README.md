<p align="center">
  <img src="docs/img/banner.svg" alt="KronoGit, con su mascota Krono" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versión-0.3.0-7c8cff" alt="Versión 0.3.0">
  <img src="https://img.shields.io/badge/Tauri-2-24c8db" alt="Tauri 2">
  <img src="https://img.shields.io/badge/Rust-estable-e5b454" alt="Rust estable">
  <img src="https://img.shields.io/badge/React-19-4cc3e8" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-3178c6" alt="TypeScript 7">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-3ecf8e" alt="Licencia MIT"></a>
</p>

<p align="center">
  <a href="#qué-puedes-hacer">Qué puedes hacer</a> ·
  <a href="#desde-tus-carpetas">Desde tus carpetas</a> ·
  <a href="#instalación">Instalación</a> ·
  <a href="#desarrollo">Desarrollo</a> ·
  <a href="#arquitectura">Arquitectura</a> ·
  <a href="docs/MEMORIA.md">Memoria técnica</a>
</p>

KronoGit es un cliente de Git de escritorio que muestra tu historial como un grafo y reduce el día a día a un botón: **Sincronizar**. Corre en tu equipo, sin servidores intermedios ni cuentas propias: usa el Git y las credenciales que ya tienes.

![Historial con grafo de ramas y detalle de un commit](docs/img/historial.png)

## Qué puedes hacer

| | |
|---|---|
| **Versionar sin saber Git** | Guarda y recupera versiones con clic derecho, sin abrir la aplicación ni aprender comandos. |
| **Ver el historial** | Grafo de ramas y merges, con etiquetas para ramas, remotos, tags y `HEAD`. |
| **Sincronizar en un clic** | Baja, integra y sube. Si hay conflictos, lo revierte y tu rama queda como estaba. |
| **Cambiar de rama sin miedo** | El auto-stash lleva tus cambios sin guardar a la otra rama. Si chocan, los conserva en el stash. |
| **Preparar commits** | Elige archivos como en Finder (Cmd+clic, Mayús+clic) e inclúyelos, sácalos, apártalos en un stash o ignóralos desde la barra de acciones o el clic derecho. |
| **Comparar sin esfuerzo** | Tu archivo frente al de Git, lado a lado y con la palabra exacta que cambió resaltada. El botón **Vista** deja elegir cómo verlo. |
| **Investigar un archivo** | Autoría línea por línea e historial, también en otra ventana. Clic derecho para abrirlo en Finder o el Explorador. |
| **Seguir tu CI/CD** | Estado junto a cada commit, jobs, logs y pull requests de GitHub y Azure DevOps. |
| **Aprender mientras usas** | Ayuda animada en el botón **?**: dónde está cada cosa y cómo trabajar con GitFlow. |
| **Publicar versiones** | Crea una etiqueta y súbela desde la sección Tags; si hay un workflow de releases, genera los instaladores. |
| **Estar al día** | Avisa cuando sale una versión nueva de KronoGit, y en **Acerca de** puedes buscarla a mano. |
| **Ponerlo a tu gusto** | Tema claro u oscuro y paneles que se redimensionan arrastrando. |

Y te acompaña **Krono**, que trabaja, celebra o se entristece según cómo vaya la operación.

![Autoría de cada línea de un archivo](docs/img/autoria.png)

## Desde tus carpetas

Clic derecho sobre un archivo o carpeta y entra en **KronoGit**:

| Opción | Qué hace |
|---|---|
| **Guardar versión** | Muestra lo que cambió y pide una nota. La primera vez prepara la carpeta |
| **Ver versiones** | Lista las versiones por fecha. **Recuperar** crea una copia junto al original, sin sobrescribirlo |
| **Sincronizar**, **Bajar** y **Subir cambios** | Comparten el proyecto con su repositorio remoto |
| **Abrir en KronoGit** | Abre el proyecto en la ventana completa |

La ventana muestra siempre a qué repositorio, rama y carpeta apunta lo que has elegido.

| Sistema | Dónde aparece el menú |
|---|---|
| Windows 11 | **Mostrar más opciones → KronoGit** |
| macOS | **Acciones rápidas** o **Servicios** |
| Linux | **Scripts → KronoGit** en Nautilus, Nemo y Caja; menú **KronoGit** en Dolphin |

El menú se activa al abrir la aplicación instalada y se puede quitar desde **Acerca de**.

### Marcas de estado (solo Windows)

El Explorador marca cada archivo y carpeta de un repositorio:

| Punto | Significa |
|---|---|
| Verde pequeño | Sin cambios |
| Naranja | Modificado, o carpeta con algo borrado |
| Azul | Nuevo |
| Rojo | En conflicto |

### Compatibilidad con hosts

| Host | Clonar, bajar y subir | Iniciar sesión | CI/CD y pull requests |
|---|:---:|:---:|:---:|
| GitHub | ✓ | ✓ | ✓ |
| Azure DevOps | ✓ | ✓ | ✓ |
| GitLab | ✓ | ✓ | – |
| Bitbucket y servidores propios | ✓ | Al conectar, con tu gestor de credenciales | – |

## Instalación

Descarga el archivo de tu sistema desde [Releases](https://github.com/Guillelin/KronoGit/releases):

| Sistema | Archivo | Cómo instalar | Git |
|---|---|---|---|
| Windows | `KronoGit_…_x64-setup.exe` | Ábrelo y sigue el asistente | El instalador ofrece instalarlo |
| macOS (Intel y Apple) | `KronoGit_…_universal.dmg` | Arrastra KronoGit a Aplicaciones | `xcode-select --install` |
| Ubuntu y Debian | `.deb` | Doble clic | Se instala solo |
| Fedora | `.rpm` | Doble clic | Se instala solo |
| Otras distribuciones | `.AppImage` | Dale permiso de ejecución y ábrelo | Instálalo con tu gestor de paquetes |

El menú **KronoGit** del clic derecho se activa al abrir la aplicación por primera vez. Las marcas de estado en los archivos solo existen en Windows.

> [!NOTE]
> Las versiones publicadas llevan todo incluido. Los instaladores no están firmados con un certificado. En Windows, SmartScreen: **Más información → Ejecutar de todas formas**. En macOS: **Ajustes del Sistema → Privacidad y seguridad → Abrir igualmente**.

### Publicar una versión

Actualiza la versión en `package.json`, `tauri.conf.json` y `Cargo.toml`, haz commit y súbelo. Después crea la etiqueta `v…` y publícala: desde KronoGit, en **Tags → ＋**, o con `git push origin v…`. GitHub Actions compila los tres sistemas y publica la release.

### Primeros pasos

1. Pulsa **Abrir carpeta** o **Clonar repositorio**.
2. Si el repositorio es privado, inicia sesión desde **Cuentas**.
3. Pulsa **Sincronizar** cuando quieras ponerte al día.

> [!TIP]
> Si usas SSH, el host debe estar ya en `known_hosts`, y las llaves con passphrase necesitan `ssh-agent`.

## Desarrollo

**Requisitos**

- Node.js 22 o posterior
- [Rust estable](https://rustup.rs)
- **Windows:** Visual Studio o Build Tools con *Desarrollo para el escritorio con C++*, que incluye el SDK de Windows
- **macOS:** `xcode-select --install`

```sh
npm install
npm run tauri dev      # desarrollo con recarga en caliente
npm run tauri build    # ejecutable e instaladores del sistema actual (en Windows, compila antes shell-overlay)
```

**Marcas del Explorador sin instalador** (Windows; reinicia después el Explorador)

```sh
cargo build --release --manifest-path src-tauri/shell-overlay/Cargo.toml
powershell -ExecutionPolicy Bypass -File src-tauri/shell-overlay/instalar.ps1   # -Quitar para desinstalar
```

**Pruebas**

```sh
npm test                                              # frontend y reglas de arquitectura
cargo test --manifest-path src-tauri/Cargo.toml       # backend, contra repositorios Git reales
cargo test --manifest-path src-tauri/shell-overlay/Cargo.toml   # marcas del Explorador (Windows)
```

## Arquitectura

Arquitectura limpia en los dos lados: las dependencias apuntan siempre hacia el dominio.

```mermaid
flowchart LR
  subgraph F["Frontend · React"]
    P["presentation"] --> A["application"] --> D["domain"]
    I["infrastructure"] --> A
  end
  subgraph B["Backend · Rust"]
    C["commands"] --> A2["application"] --> D2["domain"]
    I2["infrastructure"] --> A2
  end
  I -- "invoke()" --> C
  I2 --> G["libgit2 · CLI de git · HTTP"]
```

| Capa | Backend (`src-tauri/src`) | Frontend (`src`) |
|---|---|---|
| **Dominio** | Modelos y cálculo del grafo | Tipos, diff lado a lado y estados de CI |
| **Aplicación** | Casos de uso y puertos | Puertos y hooks |
| **Infraestructura** | libgit2, CLI de git, credenciales y HTTP | Tauri, GitHub y Azure DevOps |
| **Entrada** | `commands.rs` | `presentation/` |
| **Composición** | `lib.rs` | `container.ts` |

[`src/architecture.test.ts`](src/architecture.test.ts) falla si una capa interna depende de una externa. El porqué de cada decisión está en la [memoria técnica](docs/MEMORIA.md).

### Privacidad y seguridad

- KronoGit no guarda contraseñas ni tokens: los pide a `git credential` y no llegan a la interfaz.
- Solo consulta las APIs de GitHub y Azure DevOps, y cada credencial viaja únicamente a su propio host.
- Para avisar de versiones nuevas consulta las releases públicas de KronoGit en GitHub; no descarga ni instala nada por su cuenta.

## Licencia

KronoGit se distribuye con la [licencia MIT](LICENSE): puedes usarlo, modificarlo y redistribuirlo si conservas el aviso de copyright.

---

<p align="center">
  Hecho por <strong>Guillermo Díaz Lucero</strong><br>
  © 2026 Guillermo Díaz Lucero
</p>
