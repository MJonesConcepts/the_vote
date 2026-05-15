Unicode true
ManifestDPIAware true
ManifestDPIAwareness PerMonitorV2

!if "lzma" == "none"
  SetCompress off
!else
  SetCompressor /SOLID "lzma"
!endif

!include MUI2.nsh
!include FileFunc.nsh
!include x64.nsh
!include WordFunc.nsh
!include "utils.nsh"
!include "FileAssociation.nsh"
!include "Win\COM.nsh"
!include "Win\Propkey.nsh"
!include "StrFunc.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"
${StrCase}
${StrLoc}

!define WEBVIEW2APPGUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"
!define MANUFACTURER "${MANUFACTURER}"
!define PRODUCTNAME "${PRODUCTNAME}"
!define VERSION "${VERSION}"
!define VERSIONWITHBUILD "${VERSIONWITHBUILD}"
!define HOMEPAGE "${HOMEPAGE}"
!define INSTALLMODE "${INSTALLMODE}"
!define LICENSE "${LICENSE}"
!define INSTALLERICON "${INSTALLERICON}"
!define SIDEBARIMAGE "${SIDEBARIMAGE}"
!define HEADERIMAGE "${HEADERIMAGE}"
!define MAINBINARYNAME "${MAINBINARYNAME}"
!define MAINBINARYSRCPATH "${MAINBINARYSRCPATH}"
!define BUNDLEID "${BUNDLEID}"
!define COPYRIGHT "${COPYRIGHT}"
!define OUTFILE "${OUTFILE}"
!define ARCH "${ARCH}"
!define ADDITIONALPLUGINSPATH "${ADDITIONALPLUGINSPATH}"
!define ALLOWDOWNGRADES "${ALLOWDOWNGRADES}"
!define DISPLAYLANGUAGESELECTOR "${DISPLAYLANGUAGESELECTOR}"
!define INSTALLWEBVIEW2MODE "${INSTALLWEBVIEW2MODE}"
!define WEBVIEW2INSTALLERARGS "${WEBVIEW2INSTALLERARGS}"
!define WEBVIEW2BOOTSTRAPPERPATH "${WEBVIEW2BOOTSTRAPPERPATH}"
!define WEBVIEW2INSTALLERPATH "${WEBVIEW2INSTALLERPATH}"
!define MINIMUMWEBVIEW2VERSION "${MINIMUMWEBVIEW2VERSION}"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${PRODUCTNAME}"
!define MANUKEY "Software\${MANUFACTURER}"
!define MANUPRODUCTKEY "${MANUKEY}\${PRODUCTNAME}"
!define UNINSTALLERSIGNCOMMAND "${UNINSTALLERSIGNCOMMAND}"
!define ESTIMATEDSIZE "${ESTIMATEDSIZE}"
!define STARTMENUFOLDER "${STARTMENUFOLDER}"
!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"

Var PassiveMode
Var UpdateMode
Var NoShortcutMode
Var WixMode
Var OldMainBinaryName
; Iswi custom variables
Var TCCheckbox
Var TCCheckboxState
Var NodeCheckbox
Var NodeCheckboxState
Var TCDialog
Var NodeDialog

Name "${PRODUCTNAME}"
BrandingText "${COPYRIGHT}"
OutFile "${OUTFILE}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName" "${PRODUCTNAME}"
VIAddVersionKey "FileDescription" "${PRODUCTNAME}"
VIAddVersionKey "LegalCopyright" "${COPYRIGHT}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

!addplugindir "${ADDITIONALPLUGINSPATH}"

!if "${UNINSTALLERSIGNCOMMAND}" != ""
  !uninstfinalize '${UNINSTALLERSIGNCOMMAND}'
!endif

!if "${INSTALLMODE}" == "perMachine"
  RequestExecutionLevel admin
!endif
!if "${INSTALLMODE}" == "currentUser"
  RequestExecutionLevel user
!endif
!if "${INSTALLMODE}" == "both"
  !define MULTIUSER_MUI
  !define MULTIUSER_INSTALLMODE_INSTDIR "${PRODUCTNAME}"
  !define MULTIUSER_INSTALLMODE_COMMANDLINE
  !if "${ARCH}" == "x64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !else if "${ARCH}" == "arm64"
    !define MULTIUSER_USE_PROGRAMFILES64
  !endif
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_KEY "${UNINSTKEY}"
  !define MULTIUSER_INSTALLMODE_DEFAULT_REGISTRY_VALUENAME "CurrentUser"
  !define MULTIUSER_INSTALLMODEPAGE_SHOWUSERNAME
  !define MULTIUSER_INSTALLMODE_FUNCTION RestorePreviousInstallLocation
  !define MULTIUSER_EXECUTIONLEVEL Highest
  !include MultiUser.nsh
!endif

; ── Branding ──────────────────────────────────────────────────────────────────
!if "${INSTALLERICON}" != ""
  !define MUI_ICON "${INSTALLERICON}"
  !define MUI_UNICON "${INSTALLERICON}"
!endif
!if "${SIDEBARIMAGE}" != ""
  !define MUI_WELCOMEFINISHPAGE_BITMAP "${SIDEBARIMAGE}"
!endif
!if "${HEADERIMAGE}" != ""
  !define MUI_HEADERIMAGE
  !define MUI_HEADERIMAGE_BITMAP "${HEADERIMAGE}"
!endif

; Larger installer window via custom GUI init
!define MUI_CUSTOMFUNCTION_GUIINIT IswiGUIInit

!define MUI_LANGDLL_REGISTRY_ROOT "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

; ── Pages ─────────────────────────────────────────────────────────────────────
; 1. Welcome
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!define MUI_WELCOMEPAGE_TITLE "Welcome to Iswi"
!define MUI_WELCOMEPAGE_TEXT "Iswi is a 100% transparent social-civic platform.$\r$\n$\r$\nEvery vote, proposal and decision is cryptographically recorded on a public blockchain; permanently verifiable by anyone.$\r$\n$\r$\nYour data stays yours. No advertising algorithms. No billionaire governance.$\r$\n$\r$\nThis wizard will guide you through the installation."
!insertmacro MUI_PAGE_WELCOME

; 2. Terms and Conditions (custom nsDialogs page)
Page custom PageTermsConditions PageLeaveTermsConditions

; 3. Iswi-Linc Node Explanation (custom nsDialogs page)
Page custom PageNodeExplanation PageLeaveNodeExplanation

; 4. Reinstall check (standard Tauri page)
Var ReinstallPageCheck
Page custom PageReinstall PageLeaveReinstall

; 5. Install directory
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!insertmacro MUI_PAGE_DIRECTORY

; 6. Start menu
Var AppStartMenuFolder
!if "${STARTMENUFOLDER}" != ""
  !define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
  !define MUI_STARTMENUPAGE_DEFAULTFOLDER "${STARTMENUFOLDER}"
!else
  !define MUI_PAGE_CUSTOMFUNCTION_PRE Skip
!endif
!insertmacro MUI_PAGE_STARTMENU Application $AppStartMenuFolder

; 7. Installation progress
!insertmacro MUI_PAGE_INSTFILES

; 8. Finish
!define MUI_FINISHPAGE_NOAUTOCLOSE
!define MUI_FINISHPAGE_SHOWREADME
!define MUI_FINISHPAGE_SHOWREADME_TEXT "$(createDesktop)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateOrUpdateDesktopShortcut
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION RunMainBinary
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!insertmacro MUI_PAGE_FINISH

Function RunMainBinary
  nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
FunctionEnd

; ── Uninstaller Pages ─────────────────────────────────────────────────────────
Var DeleteAppDataCheckbox
Var DeleteAppDataCheckboxState
!define /ifndef WS_EX_LAYOUTRTL 0x00400000
!define MUI_PAGE_CUSTOMFUNCTION_SHOW un.ConfirmShow
Function un.ConfirmShow
  FindWindow $1 "#32770" "" $HWNDPARENT
  System::Call "user32::GetDpiForWindow(p r1) i .r2"
  ${If} $(^RTL) = 1
    StrCpy $3 "${__NSD_CheckBox_EXSTYLE} | ${WS_EX_LAYOUTRTL}"
    IntOp $4 50 * $2
  ${Else}
    StrCpy $3 "${__NSD_CheckBox_EXSTYLE}"
    IntOp $4 0 * $2
  ${EndIf}
  IntOp $5 100 * $2
  IntOp $6 400 * $2
  IntOp $7 25 * $2
  IntOp $4 $4 / 96
  IntOp $5 $5 / 96
  IntOp $6 $6 / 96
  IntOp $7 $7 / 96
  System::Call 'user32::CreateWindowEx(i r3, w "${__NSD_CheckBox_CLASS}", w "$(deleteAppData)", i ${__NSD_CheckBox_STYLE}, i r4, i r5, i r6, i r7, p r1, i0, i0, i0) i .s'
  Pop $DeleteAppDataCheckbox
  SendMessage $HWNDPARENT ${WM_GETFONT} 0 0 $1
  SendMessage $DeleteAppDataCheckbox ${WM_SETFONT} $1 1
FunctionEnd
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE un.ConfirmLeave
Function un.ConfirmLeave
  SendMessage $DeleteAppDataCheckbox ${BM_GETCHECK} 0 0 $DeleteAppDataCheckboxState
FunctionEnd
!define MUI_PAGE_CUSTOMFUNCTION_PRE un.SkipIfPassive
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

; Languages
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_RESERVEFILE_LANGDLL
!include "English.nsh"

; ── GUI Init | Larger window ──────────────────────────────────────────────────
Function IswiGUIInit
  ; Resize to 680x520 (default is ~502x390)
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i 0, i 0, i 680, i 520, i 0x14)'
FunctionEnd

; ── onInit ────────────────────────────────────────────────────────────────────
Function .onInit
  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/NS" $NoShortcutMode
  ${IfNot} ${Errors}
    StrCpy $NoShortcutMode 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}

  !if "${DISPLAYLANGUAGESELECTOR}" == "true"
    !insertmacro MUI_LANGDLL_DISPLAY
  !endif

  !insertmacro SetContext

  ${If} $INSTDIR == "${PLACEHOLDER_INSTALL_DIR}"
    !if "${INSTALLMODE}" == "perMachine"
      ${If} ${RunningX64}
        !if "${ARCH}" == "x64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else if "${ARCH}" == "arm64"
          StrCpy $INSTDIR "$PROGRAMFILES64\${PRODUCTNAME}"
        !else
          StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
        !endif
      ${Else}
        StrCpy $INSTDIR "$PROGRAMFILES\${PRODUCTNAME}"
      ${EndIf}
    !else if "${INSTALLMODE}" == "currentUser"
      StrCpy $INSTDIR "$LOCALAPPDATA\${PRODUCTNAME}"
    !endif
    Call RestorePreviousInstallLocation
  ${EndIf}

  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_INIT
  !endif

  ; Default node install to Yes
  StrCpy $NodeCheckboxState ${BST_CHECKED}
FunctionEnd

; ── TERMS & CONDITIONS PAGE ───────────────────────────────────────────────────
Function PageTermsConditions
  ${If} $PassiveMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Terms of Use" "Please read and accept the Iswi terms before continuing."

  nsDialogs::Create 1018
  Pop $TCDialog
  ${If} $TCDialog == error
    Abort
  ${EndIf}

  ; Terms text (scrollable)
  ${NSD_CreateText} 0 0 100% 200u \
    "ISWI | TERMS OF USE (Alpha Version)$\r$\n\
========================================$\r$\n$\r$\n\
By installing Iswi you agree to the following:$\r$\n$\r$\n\
1. ALPHA SOFTWARE$\r$\n\
   This is an early alpha release. Iswi is under active development. Profiles, posts,$\r$\n\
   votes, communities and blockchain records may be reset at any time without notice.$\r$\n\
   You will be notified and invited to create a permanent account when production launches.$\r$\n$\r$\n\
2. TRANSPARENCY IS THE PRODUCT$\r$\n\
   Every vote, post, proposal and civic action you take on Iswi is permanently and$\r$\n\
   publicly recorded on the Iswi blockchain. This is by design. Transparency is not a$\r$\n\
   feature; it is the foundation. Do not post content you would not want publicly$\r$\n\
   associated with your civic record.$\r$\n$\r$\n\
3. YOUR DATA STAYS YOURS$\r$\n\
   Iswi does not sell, profile, or monetise your personal data. We do not use your$\r$\n\
   data to serve advertising. Your data is used solely to operate the platform$\r$\n\
   for your benefit.$\r$\n$\r$\n\
4. NO BILLIONAIRE ALGORITHMS$\r$\n\
   Iswi does not use engagement-maximising algorithms that prioritise outrage,$\r$\n\
   division or addictive behaviour. The feed is chronological and community-governed.$\r$\n$\r$\n\
5. COMMUNITY STANDARDS$\r$\n\
   You agree to engage with the Iswi community in good faith and with respect.$\r$\n\
   You will not use Iswi to harass, defame, incite violence, spread deliberate$\r$\n\
   misinformation, or undermine democratic processes.$\r$\n$\r$\n\
6. CIVIC INTEGRITY$\r$\n\
   You are responsible for your votes, proposals and civic positions. Iswi provides$\r$\n\
   the platform; the quality of civic discourse depends on you.$\r$\n$\r$\n\
7. ON-CHAIN PERMANENCE$\r$\n\
   Records written to the Iswi blockchain are permanent and immutable. This includes$\r$\n\
   votes and verified civic actions. This is a feature, not a bug; it is how$\r$\n\
   accountability is maintained.$\r$\n$\r$\n\
8. NO WARRANTIES$\r$\n\
   This alpha software is provided as-is. Iswi makes no warranties regarding uptime,$\r$\n\
   data preservation or feature availability during the alpha period.$\r$\n$\r$\n\
9. GOVERNING PRINCIPLES$\r$\n\
   Iswi is guided by the principles of transparency, accountability, community$\r$\n\
   self-governance and civic integrity. All platform decisions are published publicly.$\r$\n$\r$\n\
By checking the box below you confirm you have read, understood and agree to these terms."
  Pop $0
  SendMessage $0 ${EM_SETREADONLY} 1 0

  ; Agreement checkbox
  ${NSD_CreateCheckbox} 0 210u 100% 14u "I have read and agree to the Iswi Terms of Use"
  Pop $TCCheckbox
  ${NSD_SetState} $TCCheckbox ${BST_UNCHECKED}

  nsDialogs::Show
FunctionEnd

Function PageLeaveTermsConditions
  ${NSD_GetState} $TCCheckbox $TCCheckboxState
  ${If} $TCCheckboxState <> ${BST_CHECKED}
    MessageBox MB_ICONEXCLAMATION "You must agree to the Terms of Use to install Iswi.$\r$\n$\r$\nIf you do not agree, click Cancel to exit the installer."
    Abort
  ${EndIf}
FunctionEnd

; ── ISWI-LINC NODE EXPLANATION PAGE ──────────────────────────────────────────
Function PageNodeExplanation
  ${If} $PassiveMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT "Iswi-Linc | Verification Node" "Understand how nodes secure the Iswi blockchain."

  nsDialogs::Create 1018
  Pop $NodeDialog
  ${If} $NodeDialog == error
    Abort
  ${EndIf}

  ${NSD_CreateText} 0 0 100% 200u \
    "ISWI-LINC | THE CASE FOR RUNNING A NODE$\r$\n\
========================================$\r$\n$\r$\n\
Iswi is built on a transparent public blockchain. The blockchain is only as trustworthy$\r$\n\
as the number of independent parties verifying it.$\r$\n$\r$\n\
WHAT ISWI-LINC DOES$\r$\n\
When you install Iswi-Linc on this device:$\r$\n\
  - Your device downloads and stores a copy of the Iswi blockchain header chain$\r$\n\
  - You independently verify every vote, proposal and civic action recorded on it$\r$\n\
  - No single authority; including Iswi itself; can silently alter historical records$\r$\n\
  - Your device will detect any tampering immediately$\r$\n$\r$\n\
WHY NODES MATTER$\r$\n\
Centralised systems can be silently edited. A blockchain only provides tamper-resistance$\r$\n\
when multiple independent parties hold verified copies. Each node added to the network$\r$\n\
increases the cost and difficulty of manipulating civic records.$\r$\n$\r$\n\
In practical terms: if there are 10 nodes and one organisation attempts to alter a vote$\r$\n\
result, the other 9 nodes will immediately flag the discrepancy. The more nodes exist,$\r$\n\
the stronger this protection becomes.$\r$\n$\r$\n\
THIS IS HOW ISWI KEEPS ITS TRANSPARENCY PROMISE$\r$\n\
The blockchain is not just a feature. It is the mechanism by which Iswi proves to every$\r$\n\
member that their vote has not been changed; that their voice has been recorded honestly.$\r$\n\
Your node is your personal proof.$\r$\n$\r$\n\
WHAT IT COSTS YOU$\r$\n\
  - Disk space: approximately 50-100 MB for headers (grows slowly over time)$\r$\n\
  - CPU: negligible; verification runs in the background every 6 minutes$\r$\n\
  - Network: small periodic syncs; no streaming or continuous connection required$\r$\n$\r$\n\
Iswi-Linc is completely optional. You can uninstall it at any time from Control Panel.$\r$\n\
Running a node does not give you any special access or privileges; it simply makes$\r$\n\
the network more resistant to manipulation for everyone.$\r$\n$\r$\n\
The Iswi community encourages all members to run a node."
  Pop $0
  SendMessage $0 ${EM_SETREADONLY} 1 0

  ; Opt-in checkbox
  ${NSD_CreateCheckbox} 0 210u 100% 14u "Install Iswi-Linc and help secure the blockchain (strongly recommended)"
  Pop $NodeCheckbox
  ${NSD_SetState} $NodeCheckbox ${BST_CHECKED}

  nsDialogs::Show
FunctionEnd

Function PageLeaveNodeExplanation
  ${NSD_GetState} $NodeCheckbox $NodeCheckboxState
FunctionEnd

; ── REINSTALL PAGE (standard Tauri) ──────────────────────────────────────────
Function PageReinstall
  StrCpy $0 0
  wix_loop:
    EnumRegKey $1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall" $0
    StrCmp $1 "" wix_loop_done
    IntOp $0 $0 + 1
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "DisplayName"
    ReadRegStr $R1 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "Publisher"
    StrCmp "$R0$R1" "${PRODUCTNAME}${MANUFACTURER}" 0 wix_loop
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1" "UninstallString"
    ${StrCase} $R1 $R0 "L"
    ${StrLoc} $R0 $R1 "msiexec" ">"
    StrCmp $R0 0 0 wix_loop_done
    StrCpy $WixMode 1
    StrCpy $R6 "SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\$1"
    Goto compare_version
  wix_loop_done:
  ReadRegStr $R0 SHCTX "${UNINSTKEY}" ""
  ReadRegStr $R1 SHCTX "${UNINSTKEY}" "UninstallString"
  ${IfThen} "$R0$R1" == "" ${|} Abort ${|}
  compare_version:
  StrCpy $R4 "$(older)"
  ${If} $WixMode = 1
    ReadRegStr $R0 HKLM "$R6" "DisplayVersion"
  ${Else}
    ReadRegStr $R0 SHCTX "${UNINSTKEY}" "DisplayVersion"
  ${EndIf}
  ${IfThen} $R0 == "" ${|} StrCpy $R4 "$(unknown)" ${|}
  nsis_tauri_utils::SemverCompare "${VERSION}" $R0
  Pop $R0
  ${If} $R0 = 0
    StrCpy $R1 "$(alreadyInstalledLong)"
    StrCpy $R2 "$(addOrReinstall)"
    StrCpy $R3 "$(uninstallApp)"
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$(chooseMaintenanceOption)"
  ${ElseIf} $R0 = 1
    StrCpy $R1 "$(olderOrUnknownVersionInstalled)"
    StrCpy $R2 "$(uninstallBeforeInstalling)"
    StrCpy $R3 "$(dontUninstall)"
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$(choowHowToInstall)"
  ${ElseIf} $R0 = -1
    StrCpy $R1 "$(newerVersionInstalled)"
    StrCpy $R2 "$(uninstallBeforeInstalling)"
    !if "${ALLOWDOWNGRADES}" == "true"
      StrCpy $R3 "$(dontUninstall)"
    !else
      StrCpy $R3 "$(dontUninstallDowngrade)"
    !endif
    !insertmacro MUI_HEADER_TEXT "$(alreadyInstalled)" "$(choowHowToInstall)"
  ${Else}
    Abort
  ${EndIf}
  ${If} $PassiveMode = 1
    Call PageLeaveReinstall
  ${Else}
    nsDialogs::Create 1018
    Pop $R4
    ${IfThen} $(^RTL) = 1 ${|} nsDialogs::SetRTL $(^RTL) ${|}
    ${NSD_CreateLabel} 0 0 100% 24u $R1
    Pop $R1
    ${NSD_CreateRadioButton} 30u 50u -30u 8u $R2
    Pop $R2
    ${NSD_OnClick} $R2 PageReinstallUpdateSelection
    ${NSD_CreateRadioButton} 30u 70u -30u 8u $R3
    Pop $R3
    !if "${ALLOWDOWNGRADES}" == "false"
      ${IfThen} $R0 = -1 ${|} EnableWindow $R3 0 ${|}
    !endif
    ${NSD_OnClick} $R3 PageReinstallUpdateSelection
    ${If} $ReinstallPageCheck <> 2
      SendMessage $R2 ${BM_SETCHECK} ${BST_CHECKED} 0
    ${Else}
      SendMessage $R3 ${BM_SETCHECK} ${BST_CHECKED} 0
    ${EndIf}
    ${NSD_SetFocus} $R2
    nsDialogs::Show
  ${EndIf}
FunctionEnd

Function PageReinstallUpdateSelection
  ${NSD_GetState} $R2 $R1
  ${If} $R1 == ${BST_CHECKED}
    StrCpy $ReinstallPageCheck 1
  ${Else}
    StrCpy $ReinstallPageCheck 2
  ${EndIf}
FunctionEnd

Function PageLeaveReinstall
  ${NSD_GetState} $R2 $R1
  ${If} $WixMode = 1
    Goto reinst_uninstall
  ${EndIf}
  ${If} $UpdateMode = 1
    Goto reinst_done
  ${EndIf}
  ${If} $R0 = 0
    ${If} $R1 = 1
      Goto reinst_done
    ${Else}
      Goto reinst_uninstall
    ${EndIf}
  ${ElseIf} $R0 = 1
    ${If} $R1 = 1
      Goto reinst_uninstall
    ${Else}
      Goto reinst_done
    ${EndIf}
  ${ElseIf} $R0 = -1
    ${If} $R1 = 1
      Goto reinst_uninstall
    ${Else}
      Goto reinst_done
    ${EndIf}
  ${EndIf}
  reinst_uninstall:
    HideWindow
    ClearErrors
    ${If} $WixMode = 1
      ReadRegStr $R1 HKLM "$R6" "UninstallString"
      ExecWait '$R1' $0
    ${Else}
      ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
      ReadRegStr $R1 SHCTX "${UNINSTKEY}" "UninstallString"
      ${IfThen} $UpdateMode = 1 ${|} StrCpy $R1 "$R1 /UPDATE" ${|}
      ${IfThen} $PassiveMode = 1 ${|} StrCpy $R1 "$R1 /P" ${|}
      StrCpy $R1 "$R1 _?=$4"
      ExecWait '$R1' $0
    ${EndIf}
    BringToFront
    ${IfThen} ${Errors} ${|} StrCpy $0 2 ${|}
    ${If} $0 <> 0
    ${OrIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
      ${If} $WixMode = 1
      ${AndIf} $0 = 1602
        Abort
      ${EndIf}
      ${If} $0 = 1
        Abort
      ${EndIf}
      MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
      Abort
    ${EndIf}
  reinst_done:
FunctionEnd

; ── Sections ──────────────────────────────────────────────────────────────────
Section EarlyChecks
  !if "${ALLOWDOWNGRADES}" == "false"
  ${If} ${Silent}
    ${If} $R0 = -1
      System::Call 'kernel32::AttachConsole(i -1)i.r0'
      ${If} $0 <> 0
        System::Call 'kernel32::GetStdHandle(i -11)i.r0'
        System::call 'kernel32::SetConsoleTextAttribute(i r0, i 0x0004)'
        FileWrite $0 "$(silentDowngrades)"
      ${EndIf}
      Abort
    ${EndIf}
  ${EndIf}
  !endif
SectionEnd

Section WebView2
  ${If} ${RunningX64}
    ReadRegStr $4 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${Else}
    ReadRegStr $4 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2APPGUID}" "pv"
  ${EndIf}
  ${If} $4 != ""
  ${AndIf} $4 != "0.0.0.0"
    !if "${MINIMUMWEBVIEW2VERSION}" != ""
      nsis_tauri_utils::SemverCompare "$4" "${MINIMUMWEBVIEW2VERSION}"
      Pop $R0
      ${If} $R0 >= 0
        Goto webview2_ok
      ${EndIf}
    !else
      Goto webview2_ok
    !endif
  ${EndIf}
  !if "${INSTALLWEBVIEW2MODE}" == "downloadBootstrapper"
    !define WEBVIEW2DOWNLOADPATH "$PLUGINSDIR\MicrosoftEdgeWebview2Setup.exe"
    NSISdl::download "https://go.microsoft.com/fwlink/p/?LinkId=2124703" "${WEBVIEW2DOWNLOADPATH}"
    Pop $0
    ${If} $0 <> 0
      MessageBox MB_ICONEXCLAMATION "WebView2 installation failed. Iswi requires WebView2 to run."
      Abort
    ${EndIf}
    ExecWait '"${WEBVIEW2DOWNLOADPATH}" ${WEBVIEW2INSTALLERARGS}' $0
  !endif
  webview2_ok:
SectionEnd

Section Install
  SetOutPath $INSTDIR

  !ifmacrodef NSIS_HOOK_PREINSTALL
    !insertmacro NSIS_HOOK_PREINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  ; Copy main executable
  File "${MAINBINARYSRCPATH}"

  ; Copy resources (iswi-linc-setup.exe included here by Tauri)

  ; Create uninstaller
  WriteUninstaller "$INSTDIR\uninstall.exe"

  WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR

  !if "${INSTALLMODE}" == "both"
    WriteRegStr SHCTX "${UNINSTKEY}" $MultiUser.InstallMode 1
  !endif

  ReadRegStr $OldMainBinaryName SHCTX "${UNINSTKEY}" "MainBinaryName"
  ${If} $OldMainBinaryName != ""
  ${AndIf} $OldMainBinaryName != "${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\$OldMainBinaryName"
  ${EndIf}

  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName" "${MAINBINARYNAME}.exe"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName" "${PRODUCTNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon" "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher" "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation" "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString" "$\"$INSTDIR\uninstall.exe$\""
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify" "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair" "1"

  ${GetSize} "$INSTDIR" "/M=uninstall.exe /S=0K /G=0" $0 $1 $2
  IntOp $0 $0 + ${ESTIMATEDSIZE}
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$0"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink" "${HOMEPAGE}"
  !endif

  !insertmacro MUI_STARTMENU_WRITE_BEGIN Application
    Call CreateOrUpdateStartMenuShortcut
  !insertmacro MUI_STARTMENU_WRITE_END

  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    Call CreateOrUpdateDesktopShortcut
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTINSTALL
    !insertmacro NSIS_HOOK_POSTINSTALL
  !endif

  ; ── Conditionally install Iswi-Linc ──────────────────────────────────────
  ${If} $NodeCheckboxState == ${BST_CHECKED}
    ${If} ${FileExists} "$INSTDIR\resources\iswi-linc-setup.exe"
      ExecWait '"$INSTDIR\resources\iswi-linc-setup.exe"'
    ${EndIf}
  ${EndIf}

  ${If} $PassiveMode = 1
    SetAutoClose true
  ${EndIf}
SectionEnd

Function .onInstSuccess
  ${If} $PassiveMode = 1
  ${OrIf} ${Silent}
    ${GetOptions} $CMDLINE "/R" $R0
    ${IfNot} ${Errors}
      ${GetOptions} $CMDLINE "/ARGS" $R0
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" "$R0"
    ${EndIf}
  ${EndIf}
FunctionEnd

Function un.onInit
  !insertmacro SetContext
  !if "${INSTALLMODE}" == "both"
    !insertmacro MULTIUSER_UNINIT
  !endif
  !insertmacro MUI_UNGETLANGUAGE
  ${GetOptions} $CMDLINE "/P" $PassiveMode
  ${IfNot} ${Errors}
    StrCpy $PassiveMode 1
  ${EndIf}
  ${GetOptions} $CMDLINE "/UPDATE" $UpdateMode
  ${IfNot} ${Errors}
    StrCpy $UpdateMode 1
  ${EndIf}
FunctionEnd

Section Uninstall
  !ifmacrodef NSIS_HOOK_PREUNINSTALL
    !insertmacro NSIS_HOOK_PREUNINSTALL
  !endif

  !insertmacro CheckIfAppIsRunning "${MAINBINARYNAME}.exe" "${PRODUCTNAME}"

  Delete "$INSTDIR\${MAINBINARYNAME}.exe"
  Delete "$INSTDIR\resources\iswi-linc-setup.exe"
  Delete "$INSTDIR\uninstall.exe"
  RMDir /REBOOTOK "$INSTDIR\resources"
  RMDir "$INSTDIR"

  ${If} $UpdateMode <> 1
    !insertmacro DeleteAppUserModelId
    !insertmacro MUI_STARTMENU_GETFOLDER Application $AppStartMenuFolder
    !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
      RMDir "$SMPROGRAMS\$AppStartMenuFolder"
    ${EndIf}
    !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk"
      Delete "$SMPROGRAMS\${PRODUCTNAME}.lnk"
    ${EndIf}
    !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Pop $0
    ${If} $0 = 1
      !insertmacro UnpinShortcut "$DESKTOP\${PRODUCTNAME}.lnk"
      Delete "$DESKTOP\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}

  !if "${INSTALLMODE}" == "both"
    DeleteRegKey SHCTX "${UNINSTKEY}"
  !else if "${INSTALLMODE}" == "perMachine"
    DeleteRegKey HKLM "${UNINSTKEY}"
  !else
    DeleteRegKey HKCU "${UNINSTKEY}"
  !endif

  ${If} $UpdateMode <> 1
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}

  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    DeleteRegKey SHCTX "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty SHCTX "${MANUKEY}"
    DeleteRegValue HKCU "${MANUPRODUCTKEY}" "Installer Language"
    DeleteRegKey /ifempty HKCU "${MANUPRODUCTKEY}"
    DeleteRegKey /ifempty HKCU "${MANUKEY}"
    SetShellVarContext current
    RmDir /r "$APPDATA\${BUNDLEID}"
    RmDir /r "$LOCALAPPDATA\${BUNDLEID}"
  ${EndIf}

  !ifmacrodef NSIS_HOOK_POSTUNINSTALL
    !insertmacro NSIS_HOOK_POSTUNINSTALL
  !endif

  ${If} $PassiveMode = 1
  ${OrIf} $UpdateMode = 1
    SetAutoClose true
  ${EndIf}
SectionEnd

; ── Helper Functions ──────────────────────────────────────────────────────────
Function RestorePreviousInstallLocation
  ReadRegStr $4 SHCTX "${MANUPRODUCTKEY}" ""
  StrCmp $4 "" +2 0
    StrCpy $INSTDIR $4
FunctionEnd

Function Skip
  Abort
FunctionEnd

Function SkipIfPassive
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
FunctionEnd

Function un.SkipIfPassive
  ${IfThen} $PassiveMode = 1 ${|} Abort ${|}
FunctionEnd

Function CreateOrUpdateStartMenuShortcut
  StrCpy $R0 0
  !insertmacro IsShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    StrCpy $R0 1
  ${EndIf}
  !insertmacro IsShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    StrCpy $R0 1
  ${EndIf}
  ${If} $R0 = 1
    Return
  ${EndIf}
  ${If} $WixMode = 0
    ${If} $UpdateMode = 1
    ${OrIf} $NoShortcutMode = 1
      Return
    ${EndIf}
  ${EndIf}
  !if "${STARTMENUFOLDER}" != ""
    CreateDirectory "$SMPROGRAMS\$AppStartMenuFolder"
    CreateShortcut "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\$AppStartMenuFolder\${PRODUCTNAME}.lnk"
  !else
    CreateShortcut "$SMPROGRAMS\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro SetLnkAppUserModelId "$SMPROGRAMS\${PRODUCTNAME}.lnk"
  !endif
FunctionEnd

Function CreateOrUpdateDesktopShortcut
  !insertmacro IsShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\$OldMainBinaryName"
  Pop $0
  ${If} $0 = 1
    !insertmacro SetShortcutTarget "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
    Return
  ${EndIf}
  ${If} $WixMode = 0
    ${If} $UpdateMode = 1
    ${OrIf} $NoShortcutMode = 1
      Return
    ${EndIf}
  ${EndIf}
  CreateShortcut "$DESKTOP\${PRODUCTNAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  !insertmacro SetLnkAppUserModelId "$DESKTOP\${PRODUCTNAME}.lnk"
FunctionEnd
