; Iswi Installer Hooks
; Handles: Terms & Conditions, Iswi-Linc node opt-in, conditional installation

Var InstallIswiLinc

; ─── PREINSTALL ──────────────────────────────────────────────────────────────
; Runs before files are copied. Show T&C then node opt-in.
!macro NSIS_HOOK_PREINSTALL

  ; ── Terms & Conditions ──
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION \
    "ISWI — TERMS OF USE (Alpha)$\n\
─────────────────────────────────────$\n$\n\
By continuing you agree to the following:$\n$\n\
1. ALPHA SOFTWARE — This is an early alpha release. Data, $\n\
   profiles, posts and blockchain records may be reset at any$\n\
   time without notice.$\n$\n\
2. TRANSPARENCY — Every vote, post and civic action you take$\n\
   on Iswi is permanently recorded on a public blockchain.$\n\
   This is by design. Iswi is 100% transparent.$\n$\n\
3. YOUR DATA — Iswi does not sell your data to advertisers$\n\
   or third parties. You own your data.$\n$\n\
4. COMMUNITY STANDARDS — You agree to engage respectfully$\n\
   and in good faith with the Iswi community.$\n$\n\
5. NO WARRANTIES — This software is provided as-is.$\n$\n\
Click OK to agree and continue.$\n\
Click Cancel to exit the installer." \
    IDOK terms_agreed
    Abort ; User clicked Cancel — exit installer
  terms_agreed:

  ; ── Iswi-Linc Node Opt-In ──
  MessageBox MB_YESNO|MB_ICONQUESTION \
    "ISWI-LINC — VERIFICATION NODE$\n\
─────────────────────────────────────$\n$\n\
Iswi is built on a transparent public blockchain.$\n\
Iswi-Linc is the verification node that makes it trustworthy.$\n$\n\
When you install Iswi-Linc on this device:$\n$\n\
  • Your device stores a copy of the Iswi blockchain$\n\
  • You independently verify every vote and civic action$\n\
  • No central authority can silently alter the record$\n\
  • The more nodes online, the harder tampering becomes$\n$\n\
This is how Iswi maintains 100% transparency.$\n\
Iswi-Linc is optional. You can uninstall it at any time.$\n$\n\
Would you like to install Iswi-Linc? (Recommended)" \
    IDYES install_linc IDNO skip_linc

  install_linc:
    StrCpy $InstallIswiLinc "1"
    Goto linc_decision_done
  skip_linc:
    StrCpy $InstallIswiLinc "0"
  linc_decision_done:

!macroend


; ─── POSTINSTALL ─────────────────────────────────────────────────────────────
; Runs after all files and shortcuts are created.
; If user opted in, run the iswi-linc installer.
!macro NSIS_HOOK_POSTINSTALL

  ${If} $InstallIswiLinc == "1"
    ${If} ${FileExists} "$INSTDIR\iswi-linc-setup.exe"
      ExecWait '"$INSTDIR\iswi-linc-setup.exe"'
      ; Clean up — installer should not stay in the app directory
      Delete "$INSTDIR\iswi-linc-setup.exe"
    ${EndIf}
  ${EndIf}

!macroend


; ─── PREUNINSTALL / POSTUNINSTALL (no-op) ────────────────────────────────────
!macro NSIS_HOOK_PREUNINSTALL
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
!macroend
