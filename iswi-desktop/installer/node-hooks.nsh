; Iswi-Linc installer hooks

!macro customInstall
  ; Register the iswi:// protocol handler at install time so deep links
  ; (e.g. toast action buttons) work before the user has launched the app.
  WriteRegStr HKCU "Software\Classes\iswi" "" "URL:iswi Protocol"
  WriteRegStr HKCU "Software\Classes\iswi" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\iswi\shell" "" ""
  WriteRegStr HKCU "Software\Classes\iswi\shell\open" "" ""
  WriteRegStr HKCU "Software\Classes\iswi\shell\open\command" "" '"$INSTDIR\Iswi-Linc.exe" "--" "%1"'
!macroend

!macro customUnInstall
  ; Delete agreements so reinstalling always shows T&C and node pages fresh.
  Delete "$APPDATA\Iswi-Linc\agreements.json"
  Delete "$LOCALAPPDATA\Iswi-Linc\agreements.json"
  ; Also clear legacy pre-rebrand agreement paths.
  Delete "$APPDATA\Iswi\agreements.json"
  Delete "$LOCALAPPDATA\Iswi\agreements.json"
  ; Clear verification node identity and blockchain header cache so a
  ; reinstall starts with a fresh node ID and no stale chain data.
  Delete "$APPDATA\Iswi-Linc\node-state.json"
  Delete "$LOCALAPPDATA\Iswi-Linc\node-state.json"
  Delete "$APPDATA\Iswi-Linc\chain-headers.json"
  Delete "$LOCALAPPDATA\Iswi-Linc\chain-headers.json"
  Delete "$APPDATA\Iswi-Linc\chain-headers.json.tmp"
  Delete "$LOCALAPPDATA\Iswi-Linc\chain-headers.json.tmp"
  ; Remove the iswi:// protocol handler registry entries.
  DeleteRegKey HKCU "Software\Classes\iswi"
!macroend
