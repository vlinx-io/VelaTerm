package com.velaterm.remote

import org.junit.Assert.*
import org.junit.Test

class NotificationSessionRoutingTest {
    @Test fun explicitConnectNeverClobbersNotificationSessionWithPreviousTunnelUrl() {
        val explicit = "http://127.0.0.1:24101/?session=notif-2"
        val previous = "http://127.0.0.1:23999/?session=old-1&sessionView=history&mobilePanel=git#anchor"
        assertEquals(
            explicit,
            NotificationSessionRouting.resolveLoadAddress(explicit, previous, preserveCurrentPath = false, pendingNotificationSession = null),
        )
    }

    @Test fun reconnectPreservesCurrentSessionOrSwitchesToPendingNotificationSession() {
        val previous = "http://127.0.0.1:23999/?view=mobile&session=old-1&sessionView=history&mobilePanel=git#anchor"
        assertEquals(
            "http://127.0.0.1:24102/?view=mobile&session=old-1&sessionView=history&mobilePanel=git#anchor",
            NotificationSessionRouting.resolveLoadAddress("http://127.0.0.1:24102/", previous, preserveCurrentPath = true, pendingNotificationSession = null),
        )
        assertEquals(
            "http://127.0.0.1:24102/?view=mobile&session=notif-3#anchor",
            NotificationSessionRouting.resolveLoadAddress("http://127.0.0.1:24102/", previous, preserveCurrentPath = true, pendingNotificationSession = "notif-3"),
        )
        assertEquals(
            "http://127.0.0.1:24102/?view=mobile#anchor",
            NotificationSessionRouting.resolveLoadAddress("http://127.0.0.1:24102/", previous, preserveCurrentPath = true, pendingNotificationSession = ""),
        )
    }

    @Test fun matchesDirectAndAccountNotificationConnections() {
        val grant = "11111111-2222-3333-4444-555555555555"
        val accountUrl = "https://velaterm.com/r/$grant/?session=s1"
        assertTrue(NotificationSessionRouting.matchesConnection("account_$grant", "account", accountUrl))
        assertFalse(NotificationSessionRouting.matchesConnection("account_99999999-2222-3333-4444-555555555555", "account", accountUrl))
        assertTrue(NotificationSessionRouting.matchesConnection("ssh-1", "ssh-1", "http://127.0.0.1:24000/"))
        assertFalse(NotificationSessionRouting.matchesConnection("ssh-2", "ssh-1", "http://127.0.0.1:24000/"))
        assertEquals("s1", NotificationSessionRouting.activeSessionId(accountUrl))
        assertEquals("id +&", NotificationSessionRouting.activeSessionId("http://127.0.0.1:24000/?view=mobile&session=id+%2B%26"))
        assertNull(NotificationSessionRouting.activeSessionId("http://127.0.0.1:24000/?view=mobile"))
    }
}
