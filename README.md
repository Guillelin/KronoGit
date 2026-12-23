<p align="center">
  <img src="docs/img/banner.svg" alt="KronoGit, con su mascota Krono" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/versión-0.1.0-7c8cff" alt="Versión 0.1.0">
  <img src="https://img.shields.io/badge/Tauri-2-24c8db" alt="Tauri 2">
  <img src="https://img.shields.io/badge/Rust-estable-e5b454" alt="Rust estable">
  <img src="https://img.shields.io/badge/React-19-4cc3e8" alt="React 19">
  <img src="https://img.shields.io/badge/TypeScript-7-3178c6" alt="TypeScript 7">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licencia-MIT-3ecf8e" alt="Licencia MIT"></a>
</p>

<p align="center">
  <a href="#qué-puedes-hacer">Qué puedes hacer</a> ·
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
| **Ver el historial** | Grafo de ramas y merges, con etiquetas para ramas, remotos, tags y `HEAD`. |
| **Sincronizar en un clic** | Baja, integra y sube. Si hay conflictos, lo revierte y tu rama queda como estaba. |
| **Cambiar de rama sin miedo** | El auto-stash lleva tus cambios sin guardar a la otra rama. Si chocan, los conserva en el stash. |
| **Preparar commits** | Marca los archivos que quieras incluir, escribe el mensaje y pulsa Ctrl+Enter. |
| **Investigar un archivo** | Diferencias, autoría línea por línea e historial, también en otra ventana y lado a lado. |
| **Seguir tu CI/CD** | Estado junto a cada commit, jobs, logs y pull requests de GitHub y Azure DevOps. |
| **Ponerlo a tu gusto** | Tema claro u oscuro y paneles que se redimensionan arrastrando. |

Y te acompaña **Krono**, que trabaja, celebra o se entristece según cómo vaya la operación.

![Autoría de cada línea de un archivo](docs/img/autoria.png)

### Compatibilidad con hosts

| Host | Clonar, bajar y subir | Iniciar sesión | CI/CD y pull requests |
|---|:---:|:---:|:---:|
| GitHub | ✓ | ✓ | ✓ |
| Azure DevOps | ✓ | ✓ | ✓ |
| GitLab | ✓ | ✓ | – |
| Bitbucket y servidores propios | ✓ | Al conectar, con tu gestor de credenciales | – |

## Instalación

Necesitas **Git 2.27 o posterior** en el PATH. En Windows, Git incluye el gestor de credenciales que usa el inicio de sesión.

Los instaladores se generan al [compilar](#desarrollo), en `src-tauri/target/release/bundle/`:

| Sistema | Archivo | Estado |
|---|---|---|
| Windows | `nsis/KronoGit_0.1.0_x64-setup.exe` o `msi/KronoGit_0.1.0_x64_es-ES.msi` | Compilado; la app está probada en Windows 11 |
| macOS | `dmg/` | Configurado, aún sin compilar ni probar |

> [!NOTE]
> Los instaladores no están firmados, así que Windows SmartScreen puede mostrar una advertencia.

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
npm run tauri build    # ejecutable e instaladores del sistema actual
```

**Pruebas**

```sh
npm test                                              # frontend y reglas de arquitectura
cargo test --manifest-path src-tauri/Cargo.toml       # backend, contra repositorios Git reales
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

## Licencia

KronoGit se distribuye con la [licencia MIT](LICENSE): puedes usarlo, modificarlo y redistribuirlo si conservas el aviso de copyright.

---

<p align="center">
  Hecho por <strong>Guillermo Díaz Lucero</strong><br>
  © 2026 Guillermo Díaz Lucero
</p>
