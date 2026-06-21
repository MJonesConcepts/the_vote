package co.iswi_linc.app;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricManager.Authenticators;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import androidx.fragment.app.FragmentActivity;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.integrity.IntegrityManager;
import com.google.android.play.core.integrity.IntegrityManagerFactory;
import com.google.android.play.core.integrity.IntegrityServiceException;
import com.google.android.play.core.integrity.IntegrityTokenRequest;

import java.util.concurrent.Executor;

@CapacitorPlugin(name = "IswiZkid")
public class IswiZkidPlugin extends Plugin {
    private static final String TAG = "IswiZkid";

    @PluginMethod
    public void getCapabilityStatus(PluginCall call) {
        Context context = getContext();
        PackageManager packageManager = context.getPackageManager();

        boolean physicalDevice = isPhysicalDevice();
        boolean hasCamera = packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY);

        BiometricStatus biometricStatus = getBiometricStatus(context);
        boolean attestationAvailable = isPlayIntegrityAvailable(packageManager);

        JSObject result = new JSObject();
        result.put("platform", "android");
        result.put("isPhysicalDevice", physicalDevice);
        result.put("hasCamera", hasCamera);
        result.put("hasBiometricHardware", biometricStatus.hasHardware);
        result.put("hasBiometricEnrollment", biometricStatus.hasEnrollment);
        result.put("attestationAvailable", attestationAvailable);
        result.put(
            "supported",
            physicalDevice &&
                hasCamera &&
                biometricStatus.hasHardware &&
                biometricStatus.hasEnrollment &&
                attestationAvailable
        );
        result.put("reason", getReason(physicalDevice, hasCamera, biometricStatus, attestationAvailable));

        call.resolve(result);
    }

    @PluginMethod
    public void getPlayIntegrityAttestation(PluginCall call) {
        String nonce = call.getString("nonce", "");
        if (nonce.trim().length() < 16) {
            call.reject("A nonce of at least 16 characters is required for Play Integrity attestation.");
            return;
        }

        IntegrityManager integrityManager = IntegrityManagerFactory.create(getContext());
        IntegrityTokenRequest.Builder requestBuilder = IntegrityTokenRequest
            .builder()
            .setNonce(nonce);
        if (BuildConfig.ZKID_PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER > 0) {
            requestBuilder.setCloudProjectNumber(BuildConfig.ZKID_PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER);
        }
        IntegrityTokenRequest request = requestBuilder.build();

        integrityManager
            .requestIntegrityToken(request)
            .addOnSuccessListener(response -> {
                JSObject result = new JSObject();
                result.put("platform", "android");
                result.put("token", response.token());
                call.resolve(result);
            })
            .addOnFailureListener(error -> {
                String message = "Unable to request Android Play Integrity attestation.";
                if (error instanceof IntegrityServiceException) {
                    message = message + " Error code: " + ((IntegrityServiceException) error).getErrorCode();
                } else if (error.getMessage() != null && !error.getMessage().trim().isEmpty()) {
                    message = message + " " + error.getMessage();
                }
                Log.w(TAG, message, error);
                call.reject(message, error);
            });
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        Context context = getContext();
        BiometricStatus biometricStatus = getBiometricStatus(context);
        if (!biometricStatus.hasHardware || !biometricStatus.hasEnrollment) {
            call.reject(biometricStatus.reason == null ? "Biometric authentication is not available." : biometricStatus.reason);
            return;
        }

        if (!(getActivity() instanceof FragmentActivity)) {
            call.reject("Biometric authentication is not available in this activity.");
            return;
        }

        FragmentActivity activity = (FragmentActivity) getActivity();
        activity.runOnUiThread(() -> {
            Executor executor = ContextCompat.getMainExecutor(context);
            BiometricPrompt prompt = new BiometricPrompt(
                activity,
                executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        JSObject response = new JSObject();
                        response.put("success", true);
                        response.put("platform", "android");
                        response.put("authenticatedAt", System.currentTimeMillis());
                        call.resolve(response);
                    }

                    @Override
                    public void onAuthenticationError(int errorCode, CharSequence errString) {
                        call.reject(errString == null ? "Biometric authentication failed." : errString.toString());
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        // Keep the prompt open so Android can allow another biometric attempt.
                    }
                }
            );

            BiometricPrompt.PromptInfo promptInfo = new BiometricPrompt.PromptInfo.Builder()
                .setTitle("Verify your identity")
                .setSubtitle("Use biometrics to sign in to Iswi-Linc")
                .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG)
                .setNegativeButtonText("Cancel")
                .build();

            prompt.authenticate(promptInfo);
        });
    }

    private BiometricStatus getBiometricStatus(Context context) {
        int status = BiometricManager
            .from(context)
            .canAuthenticate(Authenticators.BIOMETRIC_STRONG);

        if (status == BiometricManager.BIOMETRIC_SUCCESS) {
            return new BiometricStatus(true, true, null);
        }

        if (status == BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE) {
            return new BiometricStatus(false, false, "Biometric hardware is not available.");
        }

        if (status == BiometricManager.BIOMETRIC_ERROR_HW_UNAVAILABLE) {
            return new BiometricStatus(true, false, "Biometric hardware is currently unavailable.");
        }

        if (status == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED) {
            return new BiometricStatus(true, false, "No strong biometric is enrolled on this device.");
        }

        return new BiometricStatus(false, false, "Biometric status could not be verified.");
    }

    private boolean isPhysicalDevice() {
        String fingerprint = Build.FINGERPRINT == null ? "" : Build.FINGERPRINT.toLowerCase();
        String model = Build.MODEL == null ? "" : Build.MODEL.toLowerCase();
        String manufacturer = Build.MANUFACTURER == null ? "" : Build.MANUFACTURER.toLowerCase();
        String brand = Build.BRAND == null ? "" : Build.BRAND.toLowerCase();
        String device = Build.DEVICE == null ? "" : Build.DEVICE.toLowerCase();
        String product = Build.PRODUCT == null ? "" : Build.PRODUCT.toLowerCase();

        return !(
            fingerprint.startsWith("generic") ||
                fingerprint.contains("vbox") ||
                fingerprint.contains("test-keys") ||
                model.contains("google_sdk") ||
                model.contains("emulator") ||
                model.contains("android sdk built for") ||
                manufacturer.contains("genymotion") ||
                (brand.startsWith("generic") && device.startsWith("generic")) ||
                product.contains("sdk_google") ||
                product.contains("google_sdk") ||
                product.contains("sdk") ||
                product.contains("emulator") ||
                product.contains("simulator")
        );
    }

    private boolean isPlayIntegrityAvailable(PackageManager packageManager) {
        try {
            packageManager.getPackageInfo("com.android.vending", 0);
            packageManager.getPackageInfo("com.google.android.gms", 0);
            return true;
        } catch (PackageManager.NameNotFoundException error) {
            return false;
        }
    }

    private String getReason(
        boolean physicalDevice,
        boolean hasCamera,
        BiometricStatus biometricStatus,
        boolean attestationAvailable
    ) {
        if (!physicalDevice) return "ZKID enrollment requires a physical Android device.";
        if (!hasCamera) return "ZKID enrollment requires a device camera.";
        if (!biometricStatus.hasHardware || !biometricStatus.hasEnrollment) {
            return biometricStatus.reason;
        }
        if (!attestationAvailable) return "Android Play Integrity requires Google Play services and Play Store.";
        return "Ready";
    }

    private static class BiometricStatus {
        final boolean hasHardware;
        final boolean hasEnrollment;
        final String reason;

        BiometricStatus(boolean hasHardware, boolean hasEnrollment, String reason) {
            this.hasHardware = hasHardware;
            this.hasEnrollment = hasEnrollment;
            this.reason = reason;
        }
    }
}
