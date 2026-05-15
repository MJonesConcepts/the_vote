; Iswi Installer Hooks | Terms of Use | Node Explanation | Iswi-Linc Install

Var InstallIswiLinc

!macro NSIS_HOOK_PREINSTALL

  ; =========================================================
  ; TERMS OF USE
  ; =========================================================
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION \
    "ISWI | TERMS OF USE (Alpha)$\r$\n\
$\r$\n\
By clicking OK you agree to the following:$\r$\n\
$\r$\n\
1. ALPHA SOFTWARE$\r$\n\
   This is an early alpha release. Profiles, posts, votes$\r$\n\
   and blockchain records may be reset at any time without$\r$\n\
   notice. You will be invited to create a permanent account$\r$\n\
   when production launches.$\r$\n\
$\r$\n\
2. TRANSPARENCY IS THE PRODUCT$\r$\n\
   Every vote, post, proposal and civic action you take on$\r$\n\
   Iswi is permanently and publicly recorded on the Iswi$\r$\n\
   blockchain. This is by design. Transparency is not a$\r$\n\
   feature; it is the foundation. Do not post content you$\r$\n\
   would not want associated with your civic record.$\r$\n\
$\r$\n\
3. YOUR DATA STAYS YOURS$\r$\n\
   Iswi does not sell, profile or monetise your personal$\r$\n\
   data. We do not serve advertising. Your data is used$\r$\n\
   solely to operate the platform for your benefit.$\r$\n\
$\r$\n\
4. NO BILLIONAIRE ALGORITHMS$\r$\n\
   Iswi does not use engagement-maximising algorithms.$\r$\n\
   The feed is chronological and community-governed.$\r$\n\
$\r$\n\
5. CIVIC INTEGRITY$\r$\n\
   You are responsible for your votes and proposals.$\r$\n\
   Do not use Iswi to harass, defame, spread deliberate$\r$\n\
   misinformation or undermine democratic processes.$\r$\n\
$\r$\n\
6. ON-CHAIN PERMANENCE$\r$\n\
   Votes and verified civic actions are permanent and$\r$\n\
   immutable. This is how accountability is maintained.$\r$\n\
$\r$\n\
7. NO WARRANTIES$\r$\n\
   Alpha software is provided as-is. Iswi makes no$\r$\n\
   warranties regarding uptime or data preservation$\r$\n\
   during the alpha period.$\r$\n\
$\r$\n\
Click OK to agree and continue.$\r$\n\
Click Cancel to exit the installer." \
    IDOK terms_agreed
    Abort
  terms_agreed:

  ; =========================================================
  ; ISWI-LINC | VERIFICATION NODE EXPLANATION
  ; =========================================================
  MessageBox MB_YESNO|MB_ICONQUESTION \
    "ISWI-LINC | INDEPENDENT VERIFICATION NODE$\r$\n\
$\r$\n\
Iswi is built on a transparent public blockchain.$\r$\n\
Iswi-Linc is the tool that makes that transparency real.$\r$\n\
$\r$\n\
WHAT IS A VERIFICATION NODE?$\r$\n\
A node is a device that holds and independently verifies$\r$\n\
its own copy of the blockchain. When you run a node:$\r$\n\
$\r$\n\
  Your device stores the Iswi blockchain header chain.$\r$\n\
  You verify every vote and civic action yourself.$\r$\n\
  No central authority; including Iswi; can silently alter$\r$\n\
  historical records without your node detecting it.$\r$\n\
$\r$\n\
WHY THIS MATTERS$\r$\n\
A blockchain only provides tamper-resistance when$\r$\n\
multiple independent parties hold verified copies.$\r$\n\
$\r$\n\
If Iswi has 10 nodes and someone attempts to alter a$\r$\n\
vote result; the other 9 nodes will immediately flag the$\r$\n\
discrepancy. With 1000 nodes; manipulation becomes$\r$\n\
practically impossible.$\r$\n\
$\r$\n\
Each node you add makes the entire network stronger.$\r$\n\
Every member who runs a node protects every other member.$\r$\n\
$\r$\n\
THIS IS HOW ISWI KEEPS ITS TRANSPARENCY PROMISE$\r$\n\
The blockchain does not prove transparency on its own.$\r$\n\
The nodes do. Your node is your personal proof that$\r$\n\
your vote has been recorded honestly and has not$\r$\n\
been changed.$\r$\n\
$\r$\n\
WHAT IT COSTS$\r$\n\
  Disk: approx. 50-100 MB (grows slowly over time)$\r$\n\
  CPU: negligible; syncs briefly every 6 minutes$\r$\n\
  Network: small periodic updates; no streaming$\r$\n\
$\r$\n\
Iswi-Linc is optional. You can uninstall it at any time.$\r$\n\
$\r$\n\
Yes | Install Iswi-Linc (strongly recommended)$\r$\n\
No  | Skip for now" \
    IDYES install_linc IDNO skip_linc

  install_linc:
    StrCpy $InstallIswiLinc "1"
    Goto linc_done
  skip_linc:
    StrCpy $InstallIswiLinc "0"
  linc_done:

!macroend


!macro NSIS_HOOK_POSTINSTALL

  ${If} $InstallIswiLinc == "1"
    ${If} ${FileExists} "$INSTDIR\resources\iswi-linc-setup.exe"
      ExecWait '"$INSTDIR\resources\iswi-linc-setup.exe"'
    ${EndIf}
  ${EndIf}

!macroend


!macro NSIS_HOOK_PREUNINSTALL
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
!macroend
