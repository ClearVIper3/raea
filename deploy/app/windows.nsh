; raea 1 is in a folder of its own, under the same name in Settings: it makes way, and everything it made stays in .raea
!macro NSIS_HOOK_PREINSTALL
  ${If} ${FileExists} "$LOCALAPPDATA\Programs\raea\raea\bin\raea.exe"
    ExecWait '"$LOCALAPPDATA\Programs\raea\uninstall.exe" /S _?=$LOCALAPPDATA\Programs\raea'
  ${EndIf}
!macroend
