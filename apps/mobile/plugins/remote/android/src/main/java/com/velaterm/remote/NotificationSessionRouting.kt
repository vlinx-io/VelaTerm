package com.velaterm.remote

import java.net.URI
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.charset.StandardCharsets
import java.util.UUID

/** Pure JDK URL and connection-identity routing helpers shared by VelaRemotePlugin and JVM unit tests. */
internal object NotificationSessionRouting {
    private val transientSessionKeys = setOf("session", "sessionView", "mobilePanel")

    fun withSession(address: String, session: String?): String {
        val uri = try { URI(address) } catch (_: Exception) { return address }
        val scheme = uri.scheme ?: return address
        val authority = uri.rawAuthority ?: return address
        val retained = mutableListOf<String>()
        val rawQuery = uri.rawQuery
        if (!rawQuery.isNullOrEmpty()) {
            for (pair in rawQuery.split('&')) {
                if (pair.isEmpty()) continue
                val eq = pair.indexOf('=')
                val rawKey = if (eq >= 0) pair.substring(0, eq) else pair
                val key = try { URLDecoder.decode(rawKey, StandardCharsets.UTF_8.name()) } catch (_: Exception) { rawKey }
                if (key !in transientSessionKeys) retained.add(pair)
            }
        }
        if (!session.isNullOrEmpty() && session.toByteArray(StandardCharsets.UTF_8).size <= 256) {
            val encoded = URLEncoder.encode(session, StandardCharsets.UTF_8.name()).replace("+", "%20")
            retained.add("session=$encoded")
        }
        val path = uri.rawPath ?: ""
        val queryPart = if (retained.isEmpty()) "" else "?" + retained.joinToString("&")
        val fragmentPart = if (uri.rawFragment != null) "#" + uri.rawFragment else ""
        return "$scheme://$authority$path$queryPart$fragmentPart"
    }

    fun resolveLoadAddress(
        address: String,
        previousAddress: String?,
        preserveCurrentPath: Boolean,
        pendingNotificationSession: String?,
    ): String {
        var resolved = address
        if (preserveCurrentPath && !previousAddress.isNullOrEmpty()) {
            try {
                val target = URI(address)
                val previous = URI(previousAddress)
                if (previous.scheme == target.scheme && previous.host == target.host) {
                    val path = previous.rawPath ?: ""
                    val query = if (previous.rawQuery != null) "?" + previous.rawQuery else ""
                    val fragment = if (previous.rawFragment != null) "#" + previous.rawFragment else ""
                    resolved = "${target.scheme}://${target.rawAuthority}$path$query$fragment"
                }
            } catch (_: Exception) {
                resolved = address
            }
        }
        if (pendingNotificationSession != null) {
            resolved = withSession(resolved, pendingNotificationSession)
        }
        return resolved
    }

    fun accountNotificationId(webAddress: String?): String? {
        if (webAddress.isNullOrEmpty()) return null
        val uri = try { URI(webAddress) } catch (_: Exception) { return null }
        if (uri.scheme != "https" || (uri.host != "velaterm.com" && uri.host != "velaterm.cn")) return null
        val segments = (uri.path ?: "").split('/').filter { it.isNotEmpty() }
        if (segments.size < 2 || segments[0] != "r") return null
        val grant = try { UUID.fromString(segments[1]).toString().lowercase() } catch (_: Exception) { return null }
        return "account_$grant"
    }

    fun activeSessionId(webAddress: String?): String? {
        if (webAddress.isNullOrEmpty()) return null
        val uri = try { URI(webAddress) } catch (_: Exception) { return null }
        val rawQuery = uri.rawQuery ?: return null
        for (pair in rawQuery.split('&')) {
            if (pair.isEmpty()) continue
            val eq = pair.indexOf('=')
            val rawKey = if (eq >= 0) pair.substring(0, eq) else pair
            val key = try { URLDecoder.decode(rawKey, StandardCharsets.UTF_8.name()) } catch (_: Exception) { rawKey }
            if (key == "session" && eq >= 0) {
                val rawValue = pair.substring(eq + 1)
                val value = try { URLDecoder.decode(rawValue, StandardCharsets.UTF_8.name()) } catch (_: Exception) { rawValue }
                if (value.isNotEmpty()) return value
            }
        }
        return null
    }

    fun matchesConnection(targetId: String, activeId: String?, webAddress: String?): Boolean {
        if (activeId.isNullOrEmpty() || targetId.isEmpty()) return false
        if (activeId == "account") {
            val current = accountNotificationId(webAddress) ?: return false
            return current.equals(targetId, ignoreCase = true)
        }
        return activeId == targetId
    }
}
