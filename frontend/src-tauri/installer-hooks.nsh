; Iswi Installer Hooks
; Uses nsDialogs for scrollable custom windows with real checkboxes.
; Runs before file installation (PREINSTALL) and after (POSTINSTALL).

!include "nsDialogs.nsh"
!include "LogicLib.nsh"

Var hTC_Dlg
Var hTC_Text
Var hTC_Check
Var TC_State

Var hNode_Dlg
Var hNode_Text
Var hNode_Check
Var Node_State

!macro NSIS_HOOK_PREINSTALL

  ; =========================================================
  ; WINDOW 1: TERMS AND CONDITIONS
  ; =========================================================
  nsDialogs::Create 1018
  Pop $hTC_Dlg
  ${If} $hTC_Dlg == error
    MessageBox MB_ICONSTOP "Failed to create Terms dialog."
    Abort
  ${EndIf}

  ; 0x50A10844 = WS_VISIBLE|WS_CHILD|WS_TABSTOP|WS_VSCROLL|WS_BORDER|ES_MULTILINE|ES_AUTOVSCROLL|ES_READONLY
  nsDialogs::CreateControl "EDIT" 0x50A10844 0 0 0 100% 195u \
    "ISWI | TERMS OF USE | ALPHA VERSION$\r$\n\
$\r$\n\
By checking the box below you agree to all of the following:$\r$\n\
$\r$\n\
1. ALPHA PRODUCT$\r$\n\
   This is an early alpha release. All data; profiles; posts; votes; community$\r$\n\
   content; and blockchain records may be reset at any time without notice.$\r$\n\
   You will be invited to create a permanent account before production launch.$\r$\n\
$\r$\n\
2. TRANSPARENCY IS THE PRODUCT$\r$\n\
   Every vote; proposal; comment and civic action you take on Iswi is permanently$\r$\n\
   and publicly recorded on the Iswi blockchain. These records are cryptographically$\r$\n\
   signed; immutable; and publicly auditable by any person with internet access.$\r$\n\
   You accept that your civic participation on Iswi is; by design; a matter of$\r$\n\
   public record. Do not post content you would not want permanently associated$\r$\n\
   with your civic identity.$\r$\n\
$\r$\n\
3. YOUR DATA BELONGS TO YOU$\r$\n\
   Iswi does not sell; rent; profile; or monetise your personal data. We do not$\r$\n\
   serve advertising. Your data is used solely to operate the Iswi platform for$\r$\n\
   your benefit. You retain ownership of all content you create on Iswi.$\r$\n\
$\r$\n\
4. NO ALGORITHMIC MANIPULATION$\r$\n\
   Iswi does not use engagement-maximising algorithms that prioritise outrage;$\r$\n\
   division; or addictive behaviour. The feed is chronological and community-governed.$\r$\n\
$\r$\n\
5. CIVIC INTEGRITY AND COMMUNITY STANDARDS$\r$\n\
   You agree to engage in good faith and with respect. You will not use Iswi to$\r$\n\
   harass; defame; spread deliberate misinformation; incite hatred or violence;$\r$\n\
   undermine democratic processes; or impersonate others.$\r$\n\
$\r$\n\
6. ON-CHAIN PERMANENCE$\r$\n\
   Votes and verified civic actions are written to a public; immutable blockchain.$\r$\n\
   These records cannot be deleted or altered; including by Iswi. This is the$\r$\n\
   mechanism by which civic accountability is maintained.$\r$\n\
$\r$\n\
7. PLATFORM GOVERNANCE$\r$\n\
   Iswi is community-governed. All significant platform decisions are published$\r$\n\
   publicly. Platform rules will evolve with community input.$\r$\n\
$\r$\n\
8. ISWI-LINC AND NODE OPERATION$\r$\n\
   If you install the Iswi-Linc verification node; your device will periodically$\r$\n\
   download blockchain header data; verify the chain; and send a heartbeat$\r$\n\
   confirming your node status. No personal data is transmitted beyond a randomly$\r$\n\
   generated node identifier. Node operation is entirely voluntary.$\r$\n\
$\r$\n\
9. PRIVACY$\r$\n\
   Iswi collects only the minimum data necessary to operate the platform. We do$\r$\n\
   not collect location data; browsing history; or contact lists. You have the$\r$\n\
   right to request your data and to request account deletion at any time.$\r$\n\
$\r$\n\
10. SECURITY$\r$\n\
    In the event of a security breach affecting your data; Iswi will notify you$\r$\n\
    promptly and disclose the breach publicly; consistent with our transparency$\r$\n\
    commitments.$\r$\n\
$\r$\n\
11. LIABILITY$\r$\n\
    Iswi is provided as-is. During the alpha period; Iswi makes no warranty$\r$\n\
    regarding uptime; data preservation; or feature availability.$\r$\n\
$\r$\n\
12. GOVERNING LAW$\r$\n\
    These Terms are governed by the laws of the Republic of South Africa.$\r$\n\
    Any disputes shall be subject to the jurisdiction of the South African courts.$\r$\n\
$\r$\n\
13. CHANGES TO TERMS$\r$\n\
    All changes will be published publicly on the platform and communicated by$\r$\n\
    email. Continued use after a Terms update constitutes acceptance."
  Pop $hTC_Text

  ${NSD_CreateCheckbox} 0 200u 100% 14u \
    "I have read and agree to the Iswi Terms of Use"
  Pop $hTC_Check
  ${NSD_SetState} $hTC_Check ${BST_UNCHECKED}

  nsDialogs::Show

  ${NSD_GetState} $hTC_Check $TC_State
  ${If} $TC_State != ${BST_CHECKED}
    MessageBox MB_ICONEXCLAMATION \
      "You must read and agree to the Iswi Terms of Use to install.$\r$\n\
Please tick the checkbox and click Next to confirm agreement."
    Abort
  ${EndIf}

  ; =========================================================
  ; WINDOW 2: ISWI-LINC NODE EXPLANATION
  ; =========================================================
  nsDialogs::Create 1018
  Pop $hNode_Dlg
  ${If} $hNode_Dlg == error
    Goto node_skip
  ${EndIf}

  nsDialogs::CreateControl "EDIT" 0x50A10844 0 0 0 100% 195u \
    "ISWI-LINC | VERIFICATION NODE | WHY IT MATTERS$\r$\n\
$\r$\n\
Iswi is built on a transparent public blockchain. The blockchain records every$\r$\n\
vote; proposal; and civic action. But a blockchain alone does not guarantee$\r$\n\
transparency. What makes it trustworthy is the number of independent parties$\r$\n\
verifying it. That is what Iswi-Linc is for.$\r$\n\
$\r$\n\
WHAT YOUR NODE DOES$\r$\n\
  Downloads and stores the Iswi blockchain header chain from the network$\r$\n\
  Independently verifies the cryptographic integrity of every block$\r$\n\
  Checks that no vote or civic action has been altered or deleted$\r$\n\
  Detects tampering immediately; without relying on Iswi or any authority$\r$\n\
  Reports its status to the network so the community can see network strength$\r$\n\
$\r$\n\
WHY NODES ARE ESSENTIAL$\r$\n\
A blockchain is only as tamper-resistant as the number of independent parties$\r$\n\
holding verified copies:$\r$\n\
$\r$\n\
  1 copy: the holder can alter it without detection$\r$\n\
  2 copies: disagreement between them reveals tampering$\r$\n\
  1000 copies: simultaneously compromising the majority is practically impossible$\r$\n\
$\r$\n\
Every node added makes tampering exponentially harder. Every member who runs$\r$\n\
a node directly contributes to the integrity of the platform for everyone.$\r$\n\
$\r$\n\
YOUR NODE IS YOUR PERSONAL PROOF$\r$\n\
When you run Iswi-Linc; you are not trusting Iswi to tell you your vote was$\r$\n\
counted correctly. You are verifying it yourself. Your device holds an$\r$\n\
independent copy of the blockchain. If anyone; including Iswi itself; attempts$\r$\n\
to alter a record; your node will detect the discrepancy.$\r$\n\
$\r$\n\
This is how the transparency promise is kept; not through trust;$\r$\n\
but through independent verification.$\r$\n\
$\r$\n\
THE COST TO YOU$\r$\n\
  Storage: approximately 50 to 150 MB for blockchain headers$\r$\n\
  CPU: negligible; syncs briefly in the background every 6 minutes$\r$\n\
  Network: small periodic syncs; no continuous connection required$\r$\n\
$\r$\n\
Iswi-Linc is completely optional. You can uninstall it at any time from$\r$\n\
Windows Control Panel without affecting your Iswi account or access.$\r$\n\
$\r$\n\
The Iswi community strongly encourages all members to run a node."
  Pop $hNode_Text

  ${NSD_CreateCheckbox} 0 200u 100% 14u \
    "Install Iswi-Linc and help secure the blockchain (strongly recommended)"
  Pop $hNode_Check
  ${NSD_SetState} $hNode_Check ${BST_CHECKED}

  nsDialogs::Show

  ${NSD_GetState} $hNode_Check $Node_State
  Goto node_done

  node_skip:
    StrCpy $Node_State ${BST_UNCHECKED}
  node_done:

!macroend


!macro NSIS_HOOK_POSTINSTALL

  ${If} $Node_State == ${BST_CHECKED}
    ${If} ${FileExists} "$INSTDIR\resources\iswi-linc-setup.exe"
      ExecWait '"$INSTDIR\resources\iswi-linc-setup.exe"'
    ${EndIf}
  ${EndIf}

!macroend


!macro NSIS_HOOK_PREUNINSTALL
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
!macroend
