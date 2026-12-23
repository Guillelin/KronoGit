; Pasos extra del instalador de Windows: Git y los iconos de estado del Explorador.
; Los identificadores deben coincidir con los de shell-overlay (lib.rs e instalar.ps1).
!define KRONO_LISTA "Software\Microsoft\Windows\CurrentVersion\Explorer\ShellIconOverlayIdentifiers"

!macro KRONO_ICONO NOMBRE ID
  WriteRegStr HKLM "Software\Classes\CLSID\${ID}\InprocServer32" "" "$INSTDIR\overlay\kronogit_overlay.dll"
  WriteRegStr HKLM "Software\Classes\CLSID\${ID}\InprocServer32" "ThreadingModel" "Apartment"
  WriteRegStr HKLM "${KRONO_LISTA}\${NOMBRE}" "" "${ID}"
!macroend

!macro KRONO_QUITAR_ICONO NOMBRE ID
  DeleteRegKey HKLM "Software\Classes\CLSID\${ID}"
  DeleteRegKey HKLM "${KRONO_LISTA}\${NOMBRE}"
!macroend

!macro NSIS_HOOK_PREINSTALL
  ; El Explorador puede tener la DLL anterior cargada: no se puede sobrescribir, pero si renombrar.
  IfFileExists "$INSTDIR\overlay\kronogit_overlay.dll" 0 +5
    GetTempFileName $0 "$INSTDIR\overlay"
    Delete $0
    Rename "$INSTDIR\overlay\kronogit_overlay.dll" $0
    Delete /REBOOTOK $0
!macroend

!macro NSIS_HOOK_POSTINSTALL
  SetRegView 64
  !insertmacro KRONO_ICONO "   KronoGit1Conflicto" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A04}"
  !insertmacro KRONO_ICONO "   KronoGit2Modificado" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A02}"
  !insertmacro KRONO_ICONO "   KronoGit3Nuevo" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A03}"
  !insertmacro KRONO_ICONO "   KronoGit4SinCambios" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A01}"

  nsExec::ExecToStack 'git --version'
  Pop $0
  Pop $1
  ${If} $0 != 0
    MessageBox MB_YESNO|MB_ICONQUESTION "KronoGit necesita Git y no está instalado. ¿Instalarlo ahora?" /SD IDNO IDNO krono_fin_git
    ClearErrors
    ExecWait 'winget install --id Git.Git -e --source winget --accept-source-agreements --accept-package-agreements' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "No se pudo instalar Git. Descárgalo de https://git-scm.com/download/win" /SD IDOK
    ${EndIf}
    krono_fin_git:
  ${EndIf}

  MessageBox MB_OK|MB_ICONINFORMATION "Las marcas de estado en tus carpetas aparecerán cuando reinicies el equipo." /SD IDOK
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  SetRegView 64
  !insertmacro KRONO_QUITAR_ICONO "   KronoGit1Conflicto" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A04}"
  !insertmacro KRONO_QUITAR_ICONO "   KronoGit2Modificado" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A02}"
  !insertmacro KRONO_QUITAR_ICONO "   KronoGit3Nuevo" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A03}"
  !insertmacro KRONO_QUITAR_ICONO "   KronoGit4SinCambios" "{6B1D0C10-4F2A-4F7E-9A51-1C7E2B9D0A01}"
  ; Menu del clic derecho que registra la aplicacion para el usuario.
  DeleteRegKey HKCU "Software\Classes\*\shell\KronoGit"
  DeleteRegKey HKCU "Software\Classes\Directory\shell\KronoGit"
  DeleteRegKey HKCU "Software\Classes\Directory\Background\shell\KronoGit"
  Delete /REBOOTOK "$INSTDIR\overlay\kronogit_overlay.dll"
!macroend
