; Iswi Installer Hooks
; Opens T&C and Node explanation in Notepad for full scrollable reading,
; then confirms agreement via a checkbox dialog.

!include "nsDialogs.nsh"
!include "LogicLib.nsh"

Var hTC_Dlg
Var hTC_Check
Var TC_State
Var hNode_Dlg
Var hNode_Check
Var Node_State

!macro NSIS_HOOK_PREINSTALL

  ; =========================================================
  ; STEP 1: Open Terms of Use in Notepad for full reading
  ; =========================================================
  InitPluginsDir
  FileOpen $0 "$PLUGINSDIR\iswi-terms.txt" w
  FileWrite $0 "ISWI | TERMS OF USE | ALPHA VERSION$\r$\n"
  FileWrite $0 "==========================================$\r$\n$\r$\n"
  FileWrite $0 "By checking the checkbox on the next screen you agree to all of the following.$\r$\n$\r$\n"
  FileWrite $0 "1. ALPHA PRODUCT$\r$\n"
  FileWrite $0 "   This is an early alpha release. All data; profiles; posts; votes; community$\r$\n"
  FileWrite $0 "   content; and blockchain records may be reset at any time without notice.$\r$\n"
  FileWrite $0 "   You will be invited to create a permanent account before production launch.$\r$\n$\r$\n"
  FileWrite $0 "2. TRANSPARENCY IS THE PRODUCT$\r$\n"
  FileWrite $0 "   Every vote; proposal; comment and civic action you take on Iswi is permanently$\r$\n"
  FileWrite $0 "   and publicly recorded on the Iswi blockchain. These records are cryptographically$\r$\n"
  FileWrite $0 "   signed; immutable; and publicly auditable by anyone with internet access.$\r$\n"
  FileWrite $0 "   Your civic participation on Iswi is; by design; a matter of public record.$\r$\n"
  FileWrite $0 "   Do not post content you would not want permanently associated with your$\r$\n"
  FileWrite $0 "   civic identity.$\r$\n$\r$\n"
  FileWrite $0 "3. YOUR DATA BELONGS TO YOU$\r$\n"
  FileWrite $0 "   Iswi does not sell; rent; profile; or monetise your personal data. We do not$\r$\n"
  FileWrite $0 "   serve advertising. Your data is used solely to operate the Iswi platform for$\r$\n"
  FileWrite $0 "   your benefit. You retain ownership of all content you create on Iswi.$\r$\n$\r$\n"
  FileWrite $0 "4. NO ALGORITHMIC MANIPULATION$\r$\n"
  FileWrite $0 "   Iswi does not use engagement-maximising algorithms that prioritise outrage;$\r$\n"
  FileWrite $0 "   division; or addictive behaviour. The feed is chronological and community-governed.$\r$\n$\r$\n"
  FileWrite $0 "5. CIVIC INTEGRITY AND COMMUNITY STANDARDS$\r$\n"
  FileWrite $0 "   You agree to engage in good faith; with respect; and with the intention of$\r$\n"
  FileWrite $0 "   contributing positively to public discourse. You will not use Iswi to:$\r$\n"
  FileWrite $0 "     - Harass; threaten; or defame any individual or group$\r$\n"
  FileWrite $0 "     - Spread deliberate and material misinformation$\r$\n"
  FileWrite $0 "     - Incite hatred; violence; or discrimination$\r$\n"
  FileWrite $0 "     - Undermine democratic processes or manipulate civic outcomes$\r$\n"
  FileWrite $0 "     - Impersonate another person or organisation$\r$\n"
  FileWrite $0 "     - Post content that is illegal in your jurisdiction$\r$\n$\r$\n"
  FileWrite $0 "6. ON-CHAIN PERMANENCE AND IMMUTABILITY$\r$\n"
  FileWrite $0 "   Votes and verified civic actions are written to a public; immutable blockchain.$\r$\n"
  FileWrite $0 "   These records cannot be deleted or altered; including by Iswi. This is the$\r$\n"
  FileWrite $0 "   mechanism by which civic accountability is maintained.$\r$\n$\r$\n"
  FileWrite $0 "7. PLATFORM GOVERNANCE AND EVOLUTION$\r$\n"
  FileWrite $0 "   Iswi is community-governed. All significant platform decisions are published$\r$\n"
  FileWrite $0 "   publicly. Platform rules will evolve with community input.$\r$\n$\r$\n"
  FileWrite $0 "8. ISWI-LINC AND NODE OPERATION$\r$\n"
  FileWrite $0 "   If you install Iswi-Linc; your device will periodically download blockchain$\r$\n"
  FileWrite $0 "   header data; verify the chain; and send a heartbeat confirming node status.$\r$\n"
  FileWrite $0 "   No personal data is transmitted beyond a randomly generated node identifier.$\r$\n"
  FileWrite $0 "   Node operation is entirely voluntary and can be stopped at any time.$\r$\n$\r$\n"
  FileWrite $0 "9. PRIVACY$\r$\n"
  FileWrite $0 "   Iswi collects only the minimum data necessary to operate the platform. We do$\r$\n"
  FileWrite $0 "   not collect location data; browsing history; or contact lists. You have the$\r$\n"
  FileWrite $0 "   right to request your data and to request account deletion at any time.$\r$\n$\r$\n"
  FileWrite $0 "10. SECURITY$\r$\n"
  FileWrite $0 "    In the event of a security breach affecting your data; Iswi will notify you$\r$\n"
  FileWrite $0 "    promptly and disclose the breach publicly; consistent with our transparency$\r$\n"
  FileWrite $0 "    commitments.$\r$\n$\r$\n"
  FileWrite $0 "11. LIMITATION OF LIABILITY$\r$\n"
  FileWrite $0 "    Iswi is provided as-is. During the alpha period; Iswi makes no warranty$\r$\n"
  FileWrite $0 "    regarding uptime; data preservation; or feature availability.$\r$\n$\r$\n"
  FileWrite $0 "12. GOVERNING LAW$\r$\n"
  FileWrite $0 "    These Terms are governed by the laws of the Republic of South Africa.$\r$\n"
  FileWrite $0 "    Any disputes shall be subject to the jurisdiction of the South African courts.$\r$\n$\r$\n"
  FileWrite $0 "13. CHANGES TO THESE TERMS$\r$\n"
  FileWrite $0 "    All changes will be published publicly on the platform and communicated by$\r$\n"
  FileWrite $0 "    email. Continued use after a Terms update constitutes acceptance.$\r$\n"
  FileClose $0

  ExecShell "open" "notepad.exe" "$PLUGINSDIR\iswi-terms.txt"

  ; =========================================================
  ; STEP 2: Agreement checkbox dialog
  ; =========================================================
  nsDialogs::Create 1018
  Pop $hTC_Dlg
  ${If} $hTC_Dlg == error
    Abort
  ${EndIf}

  ${NSD_CreateLabel} 0 0u 100% 60u \
    "The Iswi Terms of Use have opened in Notepad.$\r$\n$\r$\n\
Please read them fully before continuing.$\r$\n$\r$\n\
Close Notepad when you are done; then tick the checkbox below."
  Pop $0

  ${NSD_CreateCheckbox} 0 70u 100% 14u \
    "I have read and agree to the Iswi Terms of Use"
  Pop $hTC_Check
  ${NSD_SetState} $hTC_Check ${BST_UNCHECKED}

  nsDialogs::Show

  ${NSD_GetState} $hTC_Check $TC_State
  ${If} $TC_State != ${BST_CHECKED}
    MessageBox MB_ICONEXCLAMATION \
      "You must read and agree to the Iswi Terms of Use to install.$\r$\nPlease tick the checkbox to confirm."
    Abort
  ${EndIf}

  ; =========================================================
  ; STEP 3: Open Node explanation in Notepad
  ; =========================================================
  FileOpen $0 "$PLUGINSDIR\iswi-node.txt" w
  FileWrite $0 "ISWI-LINC | VERIFICATION NODE | WHY IT MATTERS$\r$\n"
  FileWrite $0 "==========================================$\r$\n$\r$\n"
  FileWrite $0 "Iswi is built on a transparent public blockchain. The blockchain records every$\r$\n"
  FileWrite $0 "vote; proposal; and civic action. But a blockchain alone does not guarantee$\r$\n"
  FileWrite $0 "transparency. What makes it trustworthy is the number of independent parties$\r$\n"
  FileWrite $0 "verifying it. That is what Iswi-Linc is for.$\r$\n$\r$\n"
  FileWrite $0 "WHAT YOUR NODE DOES$\r$\n"
  FileWrite $0 "  Downloads and stores the Iswi blockchain header chain from the network$\r$\n"
  FileWrite $0 "  Independently verifies the cryptographic integrity of every block$\r$\n"
  FileWrite $0 "  Checks that no vote or civic action has been altered or deleted$\r$\n"
  FileWrite $0 "  Detects tampering immediately; without relying on Iswi or any authority$\r$\n"
  FileWrite $0 "  Reports its status so the community can see network strength$\r$\n$\r$\n"
  FileWrite $0 "WHY NODES ARE ESSENTIAL TO BLOCKCHAIN SECURITY$\r$\n"
  FileWrite $0 "A blockchain is only as tamper-resistant as the number of independent parties$\r$\n"
  FileWrite $0 "holding verified copies:$\r$\n$\r$\n"
  FileWrite $0 "  1 copy: the holder can alter it without detection$\r$\n"
  FileWrite $0 "  2 copies: disagreement between them reveals tampering$\r$\n"
  FileWrite $0 "  1000 copies: simultaneously compromising the majority is practically impossible$\r$\n$\r$\n"
  FileWrite $0 "Every node added makes tampering exponentially harder. Every member who runs$\r$\n"
  FileWrite $0 "a node directly contributes to the integrity of the platform for everyone.$\r$\n$\r$\n"
  FileWrite $0 "YOUR NODE IS YOUR PERSONAL PROOF$\r$\n"
  FileWrite $0 "When you run Iswi-Linc; you are not trusting Iswi to tell you your vote was$\r$\n"
  FileWrite $0 "counted correctly. You are verifying it yourself. Your device holds an$\r$\n"
  FileWrite $0 "independent copy of the blockchain. If anyone; including Iswi itself; attempts$\r$\n"
  FileWrite $0 "to alter a record; your node will detect the discrepancy immediately.$\r$\n$\r$\n"
  FileWrite $0 "This is how the transparency promise is kept; not through trust;$\r$\n"
  FileWrite $0 "but through independent verification.$\r$\n$\r$\n"
  FileWrite $0 "THE COST TO YOU$\r$\n"
  FileWrite $0 "  Storage: approximately 50 to 150 MB for blockchain headers$\r$\n"
  FileWrite $0 "  CPU: negligible; syncs briefly in the background every 6 minutes$\r$\n"
  FileWrite $0 "  Network: small periodic syncs; no continuous connection required$\r$\n$\r$\n"
  FileWrite $0 "THE COMMUNITY ARGUMENT$\r$\n"
  FileWrite $0 "Iswi's transparency is a collective responsibility. The more nodes the network$\r$\n"
  FileWrite $0 "has; the stronger the guarantee for every member. A platform with 10 nodes is$\r$\n"
  FileWrite $0 "significantly more vulnerable than one with 10;000. Running a node is the$\r$\n"
  FileWrite $0 "single most direct way you can contribute to the security and integrity of$\r$\n"
  FileWrite $0 "Iswi for the entire community.$\r$\n$\r$\n"
  FileWrite $0 "Iswi-Linc is completely optional. You can uninstall it at any time from$\r$\n"
  FileWrite $0 "Windows Control Panel without affecting your Iswi account or access.$\r$\n$\r$\n"
  FileWrite $0 "The Iswi community strongly encourages all members to run a node.$\r$\n"
  FileClose $0

  ExecShell "open" "notepad.exe" "$PLUGINSDIR\iswi-node.txt"

  ; =========================================================
  ; STEP 4: Node opt-in checkbox dialog
  ; =========================================================
  nsDialogs::Create 1018
  Pop $hNode_Dlg
  ${If} $hNode_Dlg == error
    Goto node_skip
  ${EndIf}

  ${NSD_CreateLabel} 0 0u 100% 60u \
    "Information about the Iswi-Linc verification node has opened in Notepad.$\r$\n$\r$\n\
Please read it fully before deciding.$\r$\n$\r$\n\
Close Notepad when you are done; then choose below."
  Pop $0

  ${NSD_CreateCheckbox} 0 70u 100% 14u \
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
