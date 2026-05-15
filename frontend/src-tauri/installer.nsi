; Iswi Custom NSIS Installer
; Tauri prepends all !define variables before this file is compiled.
; Do NOT redefine them here.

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

; ── Installer variables ───────────────────────────────────────────────────────
Var PassiveMode
Var UpdateMode
Var NoShortcutMode
Var WixMode
Var OldMainBinaryName
Var ReinstallPageCheck
Var AppStartMenuFolder
Var DeleteAppDataCheckbox
Var DeleteAppDataCheckboxState

; Iswi custom page variables
Var TC_hDlg
Var TC_hText
Var TC_hCheck
Var TC_Agreed
Var Node_hDlg
Var Node_hText
Var Node_hCheck
Var Node_InstallLinc

Name "${PRODUCTNAME}"
BrandingText "Iswi | A Safe Place to use your Voice"
OutFile "${OUTFILE}"

!define PLACEHOLDER_INSTALL_DIR "placeholder\${PRODUCTNAME}"
InstallDir "${PLACEHOLDER_INSTALL_DIR}"

VIProductVersion "${VERSIONWITHBUILD}"
VIAddVersionKey "ProductName"    "${PRODUCTNAME}"
VIAddVersionKey "FileDescription" "${PRODUCTNAME}"
VIAddVersionKey "LegalCopyright"  "${COPYRIGHT}"
VIAddVersionKey "FileVersion"     "${VERSION}"
VIAddVersionKey "ProductVersion"  "${VERSION}"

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
; Installer icon is set via tauri.conf.json installerIcon — Tauri injects the
; absolute path via !define INSTALLERICON before compiling this template.
; We reference it here if defined.
!ifdef INSTALLERICON
  !if "${INSTALLERICON}" != ""
    !define MUI_ICON "${INSTALLERICON}"
    !define MUI_UNICON "${INSTALLERICON}"
  !endif
!endif

!define MUI_LANGDLL_REGISTRY_ROOT      "HKCU"
!define MUI_LANGDLL_REGISTRY_KEY       "${MANUPRODUCTKEY}"
!define MUI_LANGDLL_REGISTRY_VALUENAME "Installer Language"

; Larger window on init
!define MUI_CUSTOMFUNCTION_GUIINIT IswiGUIInit

; ── Installer pages ───────────────────────────────────────────────────────────
; 1. Welcome
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!define MUI_WELCOMEPAGE_TITLE "Welcome to Iswi"
!define MUI_WELCOMEPAGE_TEXT \
  "Iswi is a 100% transparent social-civic platform.$\r$\n$\r$\n\
Every vote, every proposal, every civic action is cryptographically recorded on a public blockchain; permanently verifiable by anyone.$\r$\n$\r$\n\
Your data stays yours. No advertising algorithms. No opaque governance.$\r$\n$\r$\n\
This installer will guide you through setup. You will be asked to read and accept the Terms of Use and to decide whether to install the Iswi-Linc verification node."
!insertmacro MUI_PAGE_WELCOME

; 2. Terms & Conditions (custom nsDialogs page)
Page custom PageTermsAndConditions PageLeaveTermsAndConditions

; 3. Iswi-Linc Node Explanation (custom nsDialogs page)
Page custom PageNodeExplanation PageLeaveNodeExplanation

; 4. Reinstall check
Page custom PageReinstall PageLeaveReinstall

; 5. Directory
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!insertmacro MUI_PAGE_DIRECTORY

; 6. Start menu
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
!define MUI_FINISHPAGE_SHOWREADME_TEXT   "$(createDesktop)"
!define MUI_FINISHPAGE_SHOWREADME_FUNCTION CreateOrUpdateDesktopShortcut
!define MUI_FINISHPAGE_RUN
!define MUI_FINISHPAGE_RUN_FUNCTION RunMainBinary
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive
!insertmacro MUI_PAGE_FINISH

; Uninstaller pages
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

; ── Languages ─────────────────────────────────────────────────────────────────
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_RESERVEFILE_LANGDLL
!include "English.nsh"

; ── GUI Init | Resize to 680x520 ─────────────────────────────────────────────
Function IswiGUIInit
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

  ; Default node installation to opted-in
  StrCpy $Node_InstallLinc ${BST_CHECKED}
  StrCpy $TC_Agreed "0"
FunctionEnd

; ── TERMS AND CONDITIONS PAGE ─────────────────────────────────────────────────
Function PageTermsAndConditions
  ${If} $PassiveMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT \
    "Iswi | Terms of Use" \
    "Please read the full Terms of Use. You must agree to continue."

  nsDialogs::Create 1018
  Pop $TC_hDlg
  ${If} $TC_hDlg == error
    Abort
  ${EndIf}

  ${NSD_CreateText} 0 0u 100% 195u \
    "ISWI | TERMS OF USE | ALPHA VERSION$\r$\n\
$\r$\n\
These Terms of Use govern your use of Iswi; a 100% transparent social-civic platform.$\r$\n\
By checking the box below and proceeding with installation; you agree to all of the following.$\r$\n\
$\r$\n\
1. ACCEPTANCE OF AN ALPHA PRODUCT$\r$\n\
   Iswi is in active alpha development. Features; data structures; and the blockchain itself$\r$\n\
   may change without notice. All alpha data; including profiles; posts; votes; community$\r$\n\
   content; and blockchain records; may be erased and reset at any time. This is necessary$\r$\n\
   to improve the platform. You acknowledge this and accept the risk of data loss. You will$\r$\n\
   be notified by email and given the opportunity to create a permanent account before the$\r$\n\
   production launch.$\r$\n\
$\r$\n\
2. TRANSPARENCY AS A CORE PRINCIPLE$\r$\n\
   Iswi is built on a principle of radical transparency. Every vote; every proposal; every$\r$\n\
   comment and every civic action you take on the platform is permanently and publicly$\r$\n\
   recorded on the Iswi blockchain. These records are cryptographically signed; immutable;$\r$\n\
   and publicly auditable by any person with internet access. You accept that your civic$\r$\n\
   participation on Iswi is; by design; a matter of public record. Do not post content you$\r$\n\
   would not want permanently and publicly associated with your civic identity.$\r$\n\
$\r$\n\
3. YOUR DATA BELONGS TO YOU$\r$\n\
   Iswi does not sell; rent; profile; or monetise your personal data. We do not use your$\r$\n\
   data to serve advertising. We do not build behavioural profiles for commercial purposes.$\r$\n\
   Your data is used solely to operate the Iswi platform for your benefit and the benefit$\r$\n\
   of the community. You retain ownership of all content you create on Iswi.$\r$\n\
$\r$\n\
4. NO ALGORITHMIC MANIPULATION$\r$\n\
   Iswi does not use engagement-maximising algorithms that prioritise outrage; division;$\r$\n\
   addictive behaviour; or content designed to exploit psychological vulnerabilities.$\r$\n\
   The Iswi feed is chronological and community-governed. What rises to prominence does$\r$\n\
   so because the community chose it; not because an algorithm was paid to push it.$\r$\n\
$\r$\n\
5. CIVIC INTEGRITY AND COMMUNITY STANDARDS$\r$\n\
   You agree to engage with the Iswi community in good faith; with respect; and with$\r$\n\
   the intention of contributing positively to public discourse. You specifically agree$\r$\n\
   that you will not use Iswi to:$\r$\n\
     - Harass; threaten; or defame any individual or group$\r$\n\
     - Spread deliberate and material misinformation$\r$\n\
     - Incite hatred; violence; or discrimination$\r$\n\
     - Undermine democratic processes or manipulate civic outcomes$\r$\n\
     - Impersonate another person or organisation$\r$\n\
     - Post content that is illegal in your jurisdiction$\r$\n\
   Violations may result in account suspension. Because Iswi uses a public blockchain;$\r$\n\
   your activity on the platform is auditable even after account suspension.$\r$\n\
$\r$\n\
6. ON-CHAIN PERMANENCE AND IMMUTABILITY$\r$\n\
   You explicitly acknowledge and accept that votes; verified civic actions; and certain$\r$\n\
   content published on Iswi are written to a public; immutable blockchain. These records$\r$\n\
   cannot be deleted; altered; or removed; including by Iswi. This is not a flaw; it is$\r$\n\
   the mechanism by which civic accountability is maintained. If you vote on a proposition$\r$\n\
   or take a verifiable civic action; that action is permanent.$\r$\n\
$\r$\n\
7. PLATFORM GOVERNANCE AND EVOLUTION$\r$\n\
   Iswi is a community-governed platform. Platform rules; features; and governance$\r$\n\
   structures will evolve over time; with community input. All significant platform$\r$\n\
   decisions will be published publicly. You accept that the platform may change during$\r$\n\
   the alpha and beta periods as the governance model matures.$\r$\n\
$\r$\n\
8. ISWI-LINC AND NODE OPERATION$\r$\n\
   If you choose to install the Iswi-Linc verification node; you accept that your device$\r$\n\
   will periodically download and store blockchain header data; verify the chain; and send$\r$\n\
   a heartbeat to the network confirming your node status. No personal data is transmitted$\r$\n\
   beyond a randomly generated node identifier and a device type indicator. Node operation$\r$\n\
   is entirely voluntary and can be stopped at any time by uninstalling Iswi-Linc.$\r$\n\
$\r$\n\
9. PRIVACY AND DATA PRACTICES$\r$\n\
   Iswi collects the minimum data necessary to operate the platform. This includes your$\r$\n\
   email address; username; display name; and the content and actions you take on the$\r$\n\
   platform. We do not collect location data; browsing history; contact lists; or device$\r$\n\
   information beyond what is necessary for security and functionality. You have the right$\r$\n\
   to request a copy of your data and to request account deletion at any time.$\r$\n\
$\r$\n\
10. SECURITY RESPONSIBILITIES$\r$\n\
    You are responsible for maintaining the security of your Iswi account credentials.$\r$\n\
    Iswi uses industry-standard encryption and security practices. In the event of a$\r$\n\
    security breach affecting your data; Iswi will notify you promptly and disclose$\r$\n\
    the breach publicly; consistent with our transparency commitments.$\r$\n\
$\r$\n\
11. LIMITATION OF LIABILITY AND WARRANTIES$\r$\n\
    Iswi is provided as-is. During the alpha period; Iswi makes no warranty regarding$\r$\n\
    uptime; data preservation; feature availability; or suitability for any particular$\r$\n\
    purpose. Iswi shall not be liable for any loss of data; opportunity; or other$\r$\n\
    damages arising from use of the alpha platform. This limitation does not apply to$\r$\n\
    cases of gross negligence or intentional misconduct.$\r$\n\
$\r$\n\
12. GOVERNING LAW$\r$\n\
    These Terms are governed by the laws of the Republic of South Africa. Any disputes$\r$\n\
    arising from your use of Iswi shall be subject to the jurisdiction of the South$\r$\n\
    African courts.$\r$\n\
$\r$\n\
13. CHANGES TO THESE TERMS$\r$\n\
    Iswi reserves the right to update these Terms of Use as the platform evolves.$\r$\n\
    All changes will be published publicly on the platform and communicated to registered$\r$\n\
    users by email. Continued use of Iswi after a Terms update constitutes acceptance.$\r$\n\
$\r$\n\
By checking the box below; you confirm that you have read; understood; and agree to$\r$\n\
be bound by these Terms of Use in their entirety."
  Pop $TC_hText
  SendMessage $TC_hText ${EM_SETREADONLY} 1 0

  ${NSD_CreateCheckbox} 0 200u 100% 14u \
    "I have read and agree to the Iswi Terms of Use"
  Pop $TC_hCheck
  ${NSD_SetState} $TC_hCheck ${BST_UNCHECKED}

  nsDialogs::Show
FunctionEnd

Function PageLeaveTermsAndConditions
  ${NSD_GetState} $TC_hCheck $TC_Agreed
  ${If} $TC_Agreed != ${BST_CHECKED}
    MessageBox MB_ICONEXCLAMATION \
      "You must read and agree to the Iswi Terms of Use before installing.$\r$\n$\r$\nPlease tick the checkbox to confirm you have read and agree to the terms."
    Abort
  ${EndIf}
FunctionEnd

; ── ISWI-LINC NODE EXPLANATION PAGE ──────────────────────────────────────────
Function PageNodeExplanation
  ${If} $PassiveMode = 1
    Abort
  ${EndIf}

  !insertmacro MUI_HEADER_TEXT \
    "Iswi-Linc | Verification Node" \
    "Please read the following before deciding whether to install Iswi-Linc."

  nsDialogs::Create 1018
  Pop $Node_hDlg
  ${If} $Node_hDlg == error
    Abort
  ${EndIf}

  ${NSD_CreateText} 0 0u 100% 195u \
    "ISWI-LINC | THE VERIFICATION NODE | WHY IT MATTERS$\r$\n\
$\r$\n\
Iswi is built on a transparent public blockchain. The blockchain records every vote;$\r$\n\
proposal; and civic action on the platform. But a blockchain alone does not guarantee$\r$\n\
transparency. What makes it trustworthy is the number of independent parties verifying it.$\r$\n\
That is what Iswi-Linc is for.$\r$\n\
$\r$\n\
WHAT DOES A VERIFICATION NODE DO?$\r$\n\
When you install Iswi-Linc; your device becomes an independent node on the Iswi network.$\r$\n\
As a node; your device:$\r$\n\
$\r$\n\
  - Downloads and stores the Iswi blockchain header chain directly from the network$\r$\n\
  - Independently verifies the cryptographic integrity of every block$\r$\n\
  - Checks that no vote; proposal; or civic action has been altered or deleted$\r$\n\
  - Detects any tampering immediately; without relying on Iswi or any central authority$\r$\n\
  - Reports its health to the network so the community can see the strength of the network$\r$\n\
$\r$\n\
WHY NODES ARE ESSENTIAL TO BLOCKCHAIN SECURITY$\r$\n\
A blockchain is only as tamper-resistant as the number of independent parties holding$\r$\n\
verified copies of it. Consider the following:$\r$\n\
$\r$\n\
  If only ONE copy exists; the holder of that copy can alter it without detection.$\r$\n\
$\r$\n\
  If TWO copies exist; one party must collude with the other to alter the record$\r$\n\
  undetected. Disagreement between the two copies reveals the tampering.$\r$\n\
$\r$\n\
  If ONE THOUSAND copies exist across independent devices; any attempt to alter even$\r$\n\
  one record would require simultaneously compromising the majority of those devices.$\r$\n\
  This is computationally; logistically; and practically impossible.$\r$\n\
$\r$\n\
The security model is simple: every node added to the network makes it exponentially$\r$\n\
harder to tamper with civic records. Every member who runs a node is directly contributing$\r$\n\
to the integrity of the entire platform for every other member.$\r$\n\
$\r$\n\
YOUR NODE IS YOUR PERSONAL PROOF$\r$\n\
When you run Iswi-Linc; you are not trusting Iswi to tell you your vote was counted$\r$\n\
correctly. You are verifying it yourself. Your device holds an independent copy of the$\r$\n\
blockchain. If anyone; including Iswi itself; attempts to alter a vote or civic record;$\r$\n\
your node will detect the discrepancy and flag it. This is how the transparency promise$\r$\n\
is kept; not through trust; but through independent verification.$\r$\n\
$\r$\n\
THE COST TO YOU$\r$\n\
Running a node is designed to be lightweight:$\r$\n\
$\r$\n\
  Storage: approximately 50-150 MB for blockchain headers; growing slowly over time$\r$\n\
  CPU: negligible; verification runs briefly in the background every 6 minutes$\r$\n\
  Network: small periodic syncs; no continuous connection; no streaming$\r$\n\
  Battery (mobile): minimal; foreground service uses IMPORTANCE_LOW notification$\r$\n\
$\r$\n\
THE COMMUNITY ARGUMENT$\r$\n\
Iswi's transparency is a collective responsibility. The more nodes the network has;$\r$\n\
the stronger the guarantee for every member. A platform with 10 nodes is significantly$\r$\n\
more vulnerable than one with 10;000. Running a node is the single most direct way$\r$\n\
you can contribute to the security and integrity of Iswi for the entire community.$\r$\n\
$\r$\n\
Iswi-Linc is completely optional. You can uninstall it at any time from Windows Control$\r$\n\
Panel without affecting your Iswi account or access.$\r$\n\
$\r$\n\
The Iswi community strongly encourages all members to run a node."
  Pop $Node_hText
  SendMessage $Node_hText ${EM_SETREADONLY} 1 0

  ${NSD_CreateCheckbox} 0 200u 100% 14u \
    "Install Iswi-Linc and help secure the blockchain (strongly recommended)"
  Pop $Node_hCheck
  ${NSD_SetState} $Node_hCheck ${BST_CHECKED}

  nsDialogs::Show
FunctionEnd

Function PageLeaveNodeExplanation
  ${NSD_GetState} $Node_hCheck $Node_InstallLinc
FunctionEnd

; ── Reinstall page ────────────────────────────────────────────────────────────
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
      MessageBox MB_ICONEXCLAMATION "WebView2 installation failed. Please install manually."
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

  ; Copy resources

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

  WriteRegStr SHCTX "${UNINSTKEY}" "MainBinaryName"    "${MAINBINARYNAME}.exe"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayName"       "${PRODUCTNAME}"
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayIcon"       "$\"$INSTDIR\${MAINBINARYNAME}.exe$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "DisplayVersion"    "${VERSION}"
  WriteRegStr SHCTX "${UNINSTKEY}" "Publisher"         "${MANUFACTURER}"
  WriteRegStr SHCTX "${UNINSTKEY}" "InstallLocation"   "$\"$INSTDIR$\""
  WriteRegStr SHCTX "${UNINSTKEY}" "UninstallString"   "$\"$INSTDIR\uninstall.exe$\""
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoModify"        "1"
  WriteRegDWORD SHCTX "${UNINSTKEY}" "NoRepair"        "1"

  ${GetSize} "$INSTDIR" "/M=uninstall.exe /S=0K /G=0" $0 $1 $2
  IntOp $0 $0 + ${ESTIMATEDSIZE}
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD SHCTX "${UNINSTKEY}" "EstimatedSize" "$0"

  !if "${HOMEPAGE}" != ""
    WriteRegStr SHCTX "${UNINSTKEY}" "URLInfoAbout"  "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "URLUpdateInfo" "${HOMEPAGE}"
    WriteRegStr SHCTX "${UNINSTKEY}" "HelpLink"      "${HOMEPAGE}"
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

  ; Conditionally install Iswi-Linc based on user choice
  ${If} $Node_InstallLinc == ${BST_CHECKED}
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

Function RunMainBinary
  nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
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

; ── Helper functions ──────────────────────────────────────────────────────────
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
