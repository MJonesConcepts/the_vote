package co.iswi.app

import android.app.KeyguardManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity

/**
 * Lightweight native activity used in two roles:
 *
 * 1. FSI target (answer=false): wakes the screen so the CallStyle notification
 *    is visible on the lock screen. Finishes immediately — nothing for Samsung to suppress.
 *
 * 2. Answer intermediary (answer=true): shown over the lock screen after the user
 *    taps Answer, calls requestDismissKeyguard(), then launches MainActivity only
 *    inside the dismiss callback — after the device is actually unlocked.
 *    Samsung trusts this activity because it is native (no WebView) and is launched
 *    in response to a direct user action on an active call.
 */
class IswiCallWakeActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }

        if (intent.getBooleanExtra("answer", false)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val km = getSystemService(KeyguardManager::class.java)
                if (km != null) {
                    km.requestDismissKeyguard(this, object : KeyguardManager.KeyguardDismissCallback() {
                        override fun onDismissSucceeded()  = launchMainActivity()
                        override fun onDismissError()      = launchMainActivity()
                        override fun onDismissCancelled()  = launchMainActivity()
                    })
                    return // wait for callback — do not finish yet
                }
            }
            launchMainActivity()
        } else {
            // FSI path — screen is now awake, lock screen shows the notification
            finish()
        }
    }

    private fun launchMainActivity() {
        startActivity(
            Intent(this, MainActivity::class.java)
                .setAction(MainActivity.ACTION_ACCEPT_CALL)
                .putExtra("conversationId", intent.getStringExtra("conversationId"))
                .putExtra("callerId",       intent.getStringExtra("callerId"))
                .putExtra("callerName",     intent.getStringExtra("callerName"))
                .putExtra("mode",           intent.getStringExtra("mode"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        )
        finish()
    }
}
