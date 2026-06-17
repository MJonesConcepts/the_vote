; Iswi installer hooks

!macro customInstall
!macroend

!macro customUnInstall
  ; Delete agreements so reinstalling always shows T&C and node pages fresh
  Delete "$APPDATA\Iswi\agreements.json"
  Delete "$LOCALAPPDATA\Iswi\agreements.json"
!macroend
