; raea 1 goes by the same name in Settings, so this is put in the folder it had, wherever that is. It makes way first, and
; everything it made stays in .raea
!macro NSIS_HOOK_PREINSTALL
  ${If} ${FileExists} "$INSTDIR\raea\bin\raea.exe"
    ExecWait '"$INSTDIR\uninstall.exe" /S _?=$INSTDIR'
  ${EndIf}
!macroend
