package com.velaterm.remote

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.charset.StandardCharsets
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.util.Base64

class OtaBundleManagerTest {
    private fun signPayload(payload: String, privateKey: java.security.PrivateKey): String {
        val signer = Signature.getInstance("SHA256withECDSA")
        signer.initSign(privateKey)
        signer.update(payload.toByteArray(StandardCharsets.UTF_8))
        return Base64.getEncoder().encodeToString(signer.sign())
    }

    @Test
    fun verifySignatureAcceptsValidAndRejectsTamperedManifest() {
        val gen = KeyPairGenerator.getInstance("EC")
        gen.initialize(ECGenParameterSpec("secp256r1"))
        val pair = gen.generateKeyPair()
        val pubB64 = Base64.getEncoder().encodeToString(pair.public.encoded)

        val files = listOf(
            OtaBundleManager.ManifestFile("bootstrap/bootstrap-code.txt", 12, "a".repeat(64)),
            OtaBundleManager.ManifestFile("index.html", 48, "b".repeat(64)),
        )
        val canonical = buildString {
            append("vlx-mobile-ota-v1\n")
            append("bundleVersion=0.1.4\n")
            append("minNativeVersion=0.1\n")
            append("files=2\n")
            append("bootstrap/bootstrap-code.txt\t12\t").append("a".repeat(64)).append('\n')
            append("index.html\t48\t").append("b".repeat(64))
        }
        val sig = signPayload(canonical, pair.private)
        val valid = OtaBundleManager.RemoteManifest(
            bundleVersion = "0.1.4",
            minNativeVersion = "0.1",
            signature = sig,
            files = files,
        )
        assertTrue(OtaBundleManager.verifySignature(valid, pubB64))

        val tampered = valid.copy(bundleVersion = "0.1.5")
        assertFalse(OtaBundleManager.verifySignature(tampered, pubB64))
    }

    @Test
    fun versionCompatibilityAndSafePathGuards() {
        assertTrue(OtaBundleManager.isVersionCompatible("0.1.3", "0.1"))
        assertTrue(OtaBundleManager.isVersionCompatible("0.2.0", "0.1.3"))
        assertFalse(OtaBundleManager.isVersionCompatible("0.1.3", "0.2.0"))

        assertTrue(OtaBundleManager.isSafeRelativePath("index.html"))
        assertTrue(OtaBundleManager.isSafeRelativePath("bootstrap/native-text.json"))
        assertFalse(OtaBundleManager.isSafeRelativePath("../secret"))
        assertFalse(OtaBundleManager.isSafeRelativePath("/etc/passwd"))
        assertFalse(OtaBundleManager.isSafeRelativePath(".hidden"))

        assertTrue(OtaBundleManager.isTrustedBaseUrl("https://dl.velaterm.com/mobile-ota/v1"))
        assertTrue(OtaBundleManager.isTrustedBaseUrl("https://dl.velaterm.cn/mobile-ota/v1"))
        assertFalse(OtaBundleManager.isTrustedBaseUrl("https://evil.example.com/mobile-ota/v1"))
    }
}
