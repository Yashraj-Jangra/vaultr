package com.vaultr.mobile.autofill

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.security.GeneralSecurityException

data class AutofillItem(
    val id: String,
    val name: String,
    val domain: String?,
    val username: String,
    val password: String,
    val urls: List<String> = emptyList(),
    val isPasskey: Boolean = false,
    val passkeyRpId: String? = null,
    val passkeyCredentialId: String? = null,
    val passkeyUserHandle: String? = null,
    val passkeyPrivateKey: String? = null,
    val passkeySignCount: Long = 0L,
    val passkeyTransports: List<String> = emptyList()
)

object AutofillCredentialStore {
    private const val TAG = "VaultrAutofillStore"
    private const val LEGACY_PREFS_NAME = "vaultr_autofill_secure_cache"
    private const val PREFS_NAME = "vaultr_autofill_encrypted_cache"
    private const val PENDING_QUEUES_PREFS_NAME = "vaultr_autofill_pending_queues"
    private const val KEY_CREDENTIALS = "cached_credentials_json"
    private const val KEY_PENDING_PASSKEYS = "vaultr_pending_passkeys_json"
    private const val KEY_PENDING_LOGINS = "vaultr_pending_logins_json"
    private const val KEY_UNLOCKED_AT = "vaultr_autofill_unlocked_at"
    private const val KEY_TIMEOUT_MS = "vaultr_autofill_timeout_ms"
    private const val KEY_OWNER_USER_ID = "vaultr_autofill_owner_user_id"
    private const val KEY_PENDING_PASSKEYS_OWNER = "vaultr_pending_passkeys_owner"
    private const val KEY_PENDING_PASSKEYS_BY_OWNER = "vaultr_pending_passkeys_by_owner_json"
    private const val KEY_PENDING_LOGINS_BY_OWNER = "vaultr_pending_logins_by_owner_json"
    private const val DEFAULT_TIMEOUT_MS = 5 * 60 * 1000L // 5 minutes default
    private const val IMMEDIATE_HANDOFF_MAX_MS = 30 * 1000L // bounded single-flow handoff window for 0-min lock

    private val MULTI_TENANT_SUFFIXES = setOf(
        "github.io",
        "gitlab.io",
        "vercel.app",
        "herokuapp.com",
        "netlify.app",
        "pages.dev",
        "workers.dev",
        "web.app",
        "firebaseapp.com",
        "appspot.com",
        "blogspot.com",
        "wordpress.com",
        "s3.amazonaws.com",
        "azurewebsites.net",
        "qzz.io"
    )

    @Volatile
    private var cachedEncryptedPrefs: SharedPreferences? = null
    @Volatile
    private var cachedPendingPrefs: SharedPreferences? = null

    // In-memory cache for ultra-fast matching
    @Volatile
    private var cachedItems: List<AutofillItem> = emptyList()
    @Volatile
    private var lastUnlockedAt: Long = 0L
    @Volatile
    private var autoLockTimeoutMs: Long = DEFAULT_TIMEOUT_MS

    // Common Android package to web domain mapping table
    private val PACKAGE_DOMAIN_MAP = mapOf(
        "com.google.android.gm" to "google.com",
        "com.google.android.youtube" to "youtube.com",
        "com.google.android.apps.docs" to "google.com",
        "com.twitter.android" to "twitter.com",
        "com.facebook.katana" to "facebook.com",
        "com.facebook.orca" to "messenger.com",
        "com.instagram.android" to "instagram.com",
        "com.spotify.music" to "spotify.com",
        "com.discord" to "discord.com",
        "org.telegram.messenger" to "telegram.org",
        "com.reddit.frontpage" to "reddit.com",
        "com.netflix.mediaclient" to "netflix.com",
        "com.amazon.mShop.android.shopping" to "amazon.com",
        "com.github.android" to "github.com",
        "com.linkedin.android" to "linkedin.com",
        "com.pinterest" to "pinterest.com",
        "tv.twitch.android.app" to "twitch.tv",
        "com.zhiliaoapp.musically" to "tiktok.com",
        "com.snapchat.android" to "snapchat.com",
        "com.whatsapp" to "whatsapp.com",
        "com.slack" to "slack.com",
        "com.dropbox.android" to "dropbox.com",
        "com.valvesoftware.android.steam.community" to "steampowered.com",
        "com.epicgames.portal" to "epicgames.com",
        "com.uber.uberx" to "uber.com",
        "com.paypal.android.p2pmobile" to "paypal.com"
    )

    fun initialize(context: Context) {
        try {
            migrateAndWipeLegacyPlaintextPrefs(context)
            val prefs = getPrefs(context)
            autoLockTimeoutMs = prefs.getLong(KEY_TIMEOUT_MS, DEFAULT_TIMEOUT_MS)

            // Immediate lock (0ms): preserve active in-process handoff while staying locked on cold starts
            if (autoLockTimeoutMs == 0L) {
                val activeUnlockTs = lastUnlockedAt
                val elapsedImmediate = if (activeUnlockTs > 0L) System.currentTimeMillis() - activeUnlockTs else Long.MAX_VALUE
                if (cachedItems.isEmpty() || activeUnlockTs <= 0L || elapsedImmediate >= IMMEDIATE_HANDOFF_MAX_MS || elapsedImmediate < 0L) {
                    lockSession(context)
                }
                return
            }

            lastUnlockedAt = prefs.getLong(KEY_UNLOCKED_AT, 0L)

            // If never unlocked or auto-lock timeout has expired, mark memory cache locked (do not wipe stored credentials)
            if (lastUnlockedAt == 0L) {
                cachedItems = emptyList()
                return
            }

            if (autoLockTimeoutMs > 0L) {
                val elapsed = System.currentTimeMillis() - lastUnlockedAt
                if (elapsed >= autoLockTimeoutMs) {
                    Log.d(TAG, "Auto-lock timeout expired ($elapsed >= $autoLockTimeoutMs ms). Vault is locked.")
                    lockSession(context)
                    return
                }
            }

            if (cachedItems.isEmpty()) {
                val raw = prefs.getString(KEY_CREDENTIALS, null)
                if (!raw.isNullOrBlank()) {
                    cachedItems = parseJson(raw)
                    Log.d(TAG, "Loaded ${cachedItems.size} credentials from encrypted store")
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to initialize credentials from store", e)
        }
    }

    fun isImmediateLock(): Boolean = autoLockTimeoutMs == 0L

    fun isVaultLocked(): Boolean {
        return isVaultLockedInternal()
    }

    private fun isVaultLockedInternal(): Boolean {
        if (lastUnlockedAt == 0L) return true
        if (autoLockTimeoutMs == 0L) {
            val elapsed = System.currentTimeMillis() - lastUnlockedAt
            if (elapsed >= IMMEDIATE_HANDOFF_MAX_MS || elapsed < 0L) {
                Log.d(TAG, "Immediate lock handoff window elapsed ($elapsed ms). Vault is locked.")
                cachedItems = emptyList()
                lastUnlockedAt = 0L
                return true
            }
            return false
        }
        if (autoLockTimeoutMs > 0L && lastUnlockedAt > 0L) {
            val elapsed = System.currentTimeMillis() - lastUnlockedAt
            if (elapsed >= autoLockTimeoutMs) {
                Log.d(TAG, "Auto-lock timeout expired ($elapsed >= $autoLockTimeoutMs ms). Vault is locked.")
                cachedItems = emptyList()
                lastUnlockedAt = 0L
                return true
            }
        }
        return false
    }

    fun unlockVault(context: Context): Boolean {
        try {
            val prefs = getPrefs(context)
            autoLockTimeoutMs = prefs.getLong(KEY_TIMEOUT_MS, DEFAULT_TIMEOUT_MS)
            val raw = prefs.getString(KEY_CREDENTIALS, null)
            if (!raw.isNullOrBlank()) {
                cachedItems = parseJson(raw)
                lastUnlockedAt = System.currentTimeMillis()
                // Immediate lock sessions are held strictly in memory for the active native flow
                val editor = prefs.edit()
                if (autoLockTimeoutMs == 0L) {
                    editor.remove(KEY_UNLOCKED_AT)
                } else {
                    editor.putLong(KEY_UNLOCKED_AT, lastUnlockedAt)
                }
                editor.apply()
                Log.d(TAG, "Unlocked vault with ${cachedItems.size} credentials via native unlock (timeout=${autoLockTimeoutMs}ms)")
                return true
            }
        } catch (e: Exception) {
            Log.e(TAG, "Failed to unlock vault natively", e)
        }
        return false
    }

    /**
     * Invalidates the active unlocked session on lock or timeout while preserving
     * encrypted offline credentials for future biometric unlock.
     */
    fun lockSession(context: Context) {
        cachedItems = emptyList()
        lastUnlockedAt = 0L
        try {
            getPrefs(context).edit().remove(KEY_UNLOCKED_AT).apply()
        } catch (_: Exception) {}
    }

    fun hasStoredCredentials(context: Context): Boolean {
        val prefs = getPrefs(context)
        return !prefs.getString(KEY_CREDENTIALS, null).isNullOrBlank()
    }

    fun getStoredItems(context: Context): List<AutofillItem> {
        if (cachedItems.isNotEmpty()) return cachedItems
        return try {
            val raw = getPrefs(context).getString(KEY_CREDENTIALS, null)
            if (!raw.isNullOrBlank()) parseJson(raw) else emptyList()
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun syncCredentials(
        context: Context,
        jsonString: String,
        timeoutMs: Long = DEFAULT_TIMEOUT_MS,
        ownerUserId: String = ""
    ) {
        try {
            val incomingItems = parseJson(jsonString).toMutableList()
            val prefs = getPrefs(context)
            val effectiveOwner = ownerUserId.trim().ifBlank { prefs.getString(KEY_OWNER_USER_ID, "") ?: "" }
            if (effectiveOwner.isNotBlank()) {
                prefs.edit().putString(KEY_OWNER_USER_ID, effectiveOwner).apply()
            }

            // Merge and preserve any pending passkeys owned by the active account
            val pending = getPendingPasskeys(context, effectiveOwner)
            if (pending.isNotEmpty()) {
                for (p in pending) {
                    val pNorm = normalizeCredentialId(p.passkeyCredentialId)
                    val alreadyExists = incomingItems.any {
                        it.id == p.id || (!it.passkeyCredentialId.isNullOrBlank() && normalizeCredentialId(it.passkeyCredentialId) == pNorm)
                    }
                    if (!alreadyExists) {
                        incomingItems.add(p)
                        Log.d(TAG, "Preserved pending passkey in sync: ${p.username} on ${p.passkeyRpId}")
                    }
                }
            }

            cachedItems = incomingItems
            lastUnlockedAt = System.currentTimeMillis()
            // Preserve immediate (0) and never (<0) settings accurately (#39)
            autoLockTimeoutMs = timeoutMs

            val mergedJson = serializeToJson(incomingItems)
            val editor = prefs.edit()
                .putString(KEY_CREDENTIALS, mergedJson)
                .putLong(KEY_TIMEOUT_MS, autoLockTimeoutMs)
            if (autoLockTimeoutMs == 0L) {
                editor.remove(KEY_UNLOCKED_AT)
            } else {
                editor.putLong(KEY_UNLOCKED_AT, lastUnlockedAt)
            }
            editor.apply()
            Log.d(TAG, "Successfully synced ${incomingItems.size} credentials (including ${pending.size} pending). Timeout: ${autoLockTimeoutMs}ms")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to sync credentials", e)
        }
    }

    fun recordHeartbeat(context: Context): Boolean {
        // Refuse to revive an already expired or locked autofill session (#92)
        if (isVaultLocked() || cachedItems.isEmpty()) {
            lockSession(context)
            return false
        }
        lastUnlockedAt = System.currentTimeMillis()
        if (autoLockTimeoutMs != 0L) {
            try {
                getPrefs(context).edit().putLong(KEY_UNLOCKED_AT, lastUnlockedAt).apply()
            } catch (_: Exception) {}
        }
        return true
    }

    fun clear(context: Context): Boolean {
        cachedItems = emptyList()
        lastUnlockedAt = 0L

        // 1. Migrate/clean pending queues independently so a corrupt pending store never blocks clearing active credentials
        var pendingMigrated = false
        var cachePrefsRef: SharedPreferences? = null
        try {
            val prefs = getPrefs(context)
            cachePrefsRef = prefs
            val departingOwner = (prefs.getString(KEY_OWNER_USER_ID, "") ?: "").trim()
            val pendingPrefs = getPendingPrefs(context)

            // Preserve owner-scoped pending passkeys and unowned legacy ("") passkeys until confirmed; drop only departing owner's pending logins
            val passkeyQueues = readOwnerQueueMap(prefs, pendingPrefs, KEY_PENDING_PASSKEYS_BY_OWNER, KEY_PENDING_PASSKEYS, KEY_PENDING_PASSKEYS_OWNER)
            val loginQueues = readOwnerQueueMap(prefs, pendingPrefs, KEY_PENDING_LOGINS_BY_OWNER, KEY_PENDING_LOGINS, null)
            loginQueues.remove("")
            if (departingOwner.isNotBlank()) {
                loginQueues.remove(departingOwner)
            }

            val pendingEditor = pendingPrefs.edit()
            if (passkeyQueues.length() == 0) pendingEditor.remove(KEY_PENDING_PASSKEYS_BY_OWNER) else pendingEditor.putString(KEY_PENDING_PASSKEYS_BY_OWNER, passkeyQueues.toString())
            if (loginQueues.length() == 0) pendingEditor.remove(KEY_PENDING_LOGINS_BY_OWNER) else pendingEditor.putString(KEY_PENDING_LOGINS_BY_OWNER, loginQueues.toString())
            pendingMigrated = pendingEditor.commit()
            if (!pendingMigrated) {
                Log.w(TAG, "Pending queue commit returned false during sign-out; retaining source queue keys")
            }
        } catch (e: Exception) {
            Log.w(TAG, "Failed to update pending queues during sign-out; proceeding to clear cached credentials", e)
        }

        // 2. Always remove cached credentials, active session metadata, and departing pending logins
        var cacheCleared = false
        try {
            val prefs = cachePrefsRef ?: getPrefs(context)
            val editor = prefs.edit()
                .remove(KEY_CREDENTIALS)
                .remove(KEY_UNLOCKED_AT)
                .remove(KEY_PENDING_LOGINS)
                .remove(KEY_OWNER_USER_ID)
            if (pendingMigrated) {
                editor
                    .remove(KEY_PENDING_PASSKEYS)
                    .remove(KEY_PENDING_PASSKEYS_OWNER)
                    .remove(KEY_PENDING_PASSKEYS_BY_OWNER)
            }
            cacheCleared = editor.commit()
            Log.d(TAG, "Wiped autofill credential store (cacheCleared=$cacheCleared, pendingMigrated=$pendingMigrated)")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to clear credentials", e)
        }

        wipeLegacyPlaintextPrefs(context)
        return cacheCleared
    }

    fun getCount(): Int {
        if (isVaultLocked()) return 0
        return cachedItems.size
    }

    fun getAll(): List<AutofillItem> {
        if (isVaultLocked()) return emptyList()
        return cachedItems
    }

    private fun isSafeSubdomainOrParentMatch(a: String, b: String): Boolean {
        if (a == b) return true
        val parent = if (a.endsWith(".$b")) b else if (b.endsWith(".$a")) a else return false
        if (!parent.contains(".") || MULTI_TENANT_SUFFIXES.contains(parent)) {
            return false
        }
        return true
    }

    private fun matchItemsAgainstDestination(
        items: List<AutofillItem>,
        webDomain: String?,
        packageName: String?
    ): List<AutofillItem> {
        val cleanWeb = webDomain?.takeIf { it.isNotBlank() }?.let { normalizeDomain(it) }
        val cleanPkg = packageName?.trim()?.lowercase()?.takeIf { it.isNotBlank() }
        if (cleanWeb == null && cleanPkg == null) return emptyList()

        // Web context uses only verified web domains (no native app/display-name fallback) (#94)
        val mappedDomain = if (cleanWeb == null && cleanPkg != null) PACKAGE_DOMAIN_MAP[cleanPkg] else null

        val matches = mutableListOf<AutofillItem>()
        for (item in items) {
            var matched = false

            if (cleanWeb != null) {
                if (!item.domain.isNullOrBlank() && !item.domain.lowercase().startsWith("androidapp:")) {
                    val itemDomain = normalizeDomain(item.domain)
                    if (isSafeSubdomainOrParentMatch(cleanWeb, itemDomain)) {
                        matched = true
                    }
                }
                if (!matched) {
                    for (u in item.urls) {
                        val lowerUrl = u.trim().lowercase()
                        if (lowerUrl.startsWith("androidapp:") || lowerUrl.startsWith("android:")) continue
                        val uDomain = normalizeDomain(u)
                        if (uDomain.isNotBlank() && isSafeSubdomainOrParentMatch(cleanWeb, uDomain)) {
                            matched = true
                            break
                        }
                    }
                }
            } else if (cleanPkg != null) {
                // Native Android app target: require explicit androidapp:<package> or verified PACKAGE_DOMAIN_MAP
                if (item.domain?.lowercase()?.startsWith("androidapp:") == true) {
                    val pkg = item.domain.substringAfter(":").removePrefix("//").trim()
                    if (pkg.equals(cleanPkg, ignoreCase = true)) {
                        matched = true
                    }
                }
                if (!matched && mappedDomain != null) {
                    if (!item.domain.isNullOrBlank()) {
                        val itemDomain = normalizeDomain(item.domain)
                        if (isSafeSubdomainOrParentMatch(mappedDomain, itemDomain)) {
                            matched = true
                        }
                    }
                    if (!matched) {
                        for (u in item.urls) {
                            val uDomain = normalizeDomain(u)
                            if (uDomain.isNotBlank() && isSafeSubdomainOrParentMatch(mappedDomain, uDomain)) {
                                matched = true
                                break
                            }
                        }
                    }
                }
                if (!matched) {
                    for (u in item.urls) {
                        if (u.lowercase().startsWith("androidapp:")) {
                            val pkg = u.substringAfter(":").removePrefix("//").trim()
                            if (pkg.equals(cleanPkg, ignoreCase = true)) {
                                matched = true
                                break
                            }
                        }
                    }
                }
            }

            if (matched) {
                matches.add(item)
            }
        }
        return matches.distinctBy { it.id }
    }

    /**
     * Finds matching credentials strictly by destination (website domain vs Android package name).
     * Automatic suggestions never fall back to display-name substring matching (#94).
     */
    fun findMatches(webDomain: String?, packageName: String?): List<AutofillItem> {
        if (isVaultLocked()) return emptyList()
        return matchItemsAgainstDestination(cachedItems, webDomain, packageName)
    }

    fun findMatches(target: String?): List<AutofillItem> {
        if (isVaultLocked() || target.isNullOrBlank()) return emptyList()
        val trimmed = target.trim()
        val isLikelyWeb = trimmed.contains("://") || (!trimmed.startsWith("com.") && !trimmed.startsWith("org.") && !trimmed.startsWith("io.") && trimmed.contains("."))
        return if (isLikelyWeb && !trimmed.startsWith("androidapp:")) {
            matchItemsAgainstDestination(cachedItems, trimmed, null)
        } else {
            matchItemsAgainstDestination(cachedItems, null, trimmed)
        }
    }

    fun normalizeDomain(input: String): String {
        var clean = input.trim().lowercase()
        // Remove androidapp: scheme
        if (clean.startsWith("androidapp://")) {
            clean = clean.removePrefix("androidapp://")
        } else if (clean.startsWith("androidapp:")) {
            clean = clean.removePrefix("androidapp:")
        }
        // Remove http/https
        if (clean.startsWith("http://") || clean.startsWith("https://")) {
            try {
                val uri = URI(clean)
                clean = uri.host ?: clean
            } catch (_: Exception) {
                clean = clean.replace(Regex("^https?://"), "")
            }
        }
        // Remove port and path
        clean = clean.split("/")[0].split(":")[0].split("?")[0].split("#")[0]
        // Strip www. prefix
        if (clean.startsWith("www.")) {
            clean = clean.removePrefix("www.")
        }
        return clean
    }

    fun getPasskeyCount(context: Context? = null): Int {
        if (context != null) {
            val stored = getStoredItems(context)
            val pending = getPendingPasskeys(context)
            return (stored + pending).distinctBy { it.id }.count { it.isPasskey && !it.passkeyCredentialId.isNullOrBlank() }
        }
        if (cachedItems.isNotEmpty()) {
            return cachedItems.count { it.isPasskey && !it.passkeyCredentialId.isNullOrBlank() }
        }
        return 0
    }

    fun findPasskeys(rpId: String?): List<AutofillItem> {
        if (isVaultLocked() || rpId.isNullOrBlank()) return emptyList()
        val cleanRp = normalizeDomain(rpId)
        val mappedDomain = PACKAGE_DOMAIN_MAP[cleanRp.lowercase()]
        return cachedItems.filter { item ->
            if (!item.isPasskey || item.passkeyCredentialId.isNullOrBlank()) return@filter false

            val itemRp = item.passkeyRpId?.takeIf { it.isNotBlank() }?.let { normalizeDomain(it) }
            val itemDomain = item.domain?.takeIf { it.isNotBlank() }?.let { normalizeDomain(it) }

            // 1. Direct match on RP ID or domain
            if (itemRp == cleanRp || itemDomain == cleanRp) return@filter true
            if (mappedDomain != null && (itemRp == mappedDomain || itemDomain == mappedDomain)) return@filter true

            // 2. Subdomain / parent domain match (e.g. login.live.com vs live.com)
            if (itemRp != null && (cleanRp.endsWith(".$itemRp") || itemRp.endsWith(".$cleanRp"))) return@filter true
            if (itemDomain != null && (cleanRp.endsWith(".$itemDomain") || itemDomain.endsWith(".$cleanRp"))) return@filter true

            // 3. URLs match
            for (u in item.urls) {
                val uDomain = normalizeDomain(u)
                if (uDomain == cleanRp || (mappedDomain != null && uDomain == mappedDomain)) return@filter true
                if (cleanRp.endsWith(".$uDomain") || uDomain.endsWith(".$cleanRp")) return@filter true
            }

            false
        }
    }

    fun normalizeCredentialId(id: String?): String {
        if (id.isNullOrBlank()) return ""
        return id.trim().replace(Regex("=+$"), "").replace('-', '+').replace('_', '/')
    }

    /**
     * Searches passkeys from local secure storage even if vault memory cache is currently locked.
     * Essential for Credential Manager discovery to provide passkey entries directly.
     * Strictly scopes passkeys to the requested relying party domain to prevent cross-origin leaks.
     */
    fun findPasskeysInStorage(
        context: Context,
        rpId: String?,
        allowCredentials: List<String> = emptyList()
    ): List<AutofillItem> {
        val stored = getStoredItems(context)
        val pending = getPendingPasskeys(context)
        val allItems = (stored + pending).distinctBy { it.id }
        val passkeyItems = allItems.filter { it.isPasskey && !it.passkeyCredentialId.isNullOrBlank() }
        if (passkeyItems.isEmpty() || rpId.isNullOrBlank()) return emptyList()

        val cleanRp = normalizeDomain(rpId)
        val mappedDomain = PACKAGE_DOMAIN_MAP[cleanRp.lowercase()]

        // 1. Strictly scope passkeys to the requesting Relying Party domain
        val rpMatchingItems = passkeyItems.filter { item ->
            val itemRp = item.passkeyRpId?.takeIf { it.isNotBlank() }?.let { normalizeDomain(it) }
            val itemDomain = item.domain?.takeIf { it.isNotBlank() }?.let { normalizeDomain(it) }

            if (itemRp == cleanRp || itemDomain == cleanRp) return@filter true
            if (mappedDomain != null && (itemRp == mappedDomain || itemDomain == mappedDomain)) return@filter true
            if (itemRp != null && (cleanRp.endsWith(".$itemRp") || itemRp.endsWith(".$cleanRp"))) return@filter true
            if (itemDomain != null && (cleanRp.endsWith(".$itemDomain") || itemDomain.endsWith(".$cleanRp"))) return@filter true

            for (u in item.urls) {
                val uDomain = normalizeDomain(u)
                if (uDomain == cleanRp || (mappedDomain != null && uDomain == mappedDomain)) return@filter true
                if (cleanRp.endsWith(".$uDomain") || uDomain.endsWith(".$cleanRp")) return@filter true
            }
            false
        }

        // 2. If relying party provided explicit allowCredentials IDs, match within RP-scoped passkeys
        val allowedNormalized = allowCredentials.map { normalizeCredentialId(it) }.filter { it.isNotBlank() }.toSet()
        if (allowedNormalized.isNotEmpty()) {
            val idMatches = rpMatchingItems.filter { item ->
                allowedNormalized.contains(normalizeCredentialId(item.passkeyCredentialId))
            }
            if (idMatches.isNotEmpty()) {
                return idMatches
            }
        }

        // 3. Otherwise return all discoverable passkeys for this RP (e.g. conditional UI / autofill)
        return rpMatchingItems
    }

    /**
     * Searches logins from local encrypted storage by verified destination.
     */
    fun findMatchesInStorage(context: Context, webDomain: String?, packageName: String?): List<AutofillItem> {
        val items = getStoredItems(context)
        return matchItemsAgainstDestination(items, webDomain, packageName)
    }

    fun findMatchesInStorage(context: Context, target: String?): List<AutofillItem> {
        if (target.isNullOrBlank()) return emptyList()
        val trimmed = target.trim()
        val items = getStoredItems(context)
        val isLikelyWeb = trimmed.contains("://") || (!trimmed.startsWith("com.") && !trimmed.startsWith("org.") && !trimmed.startsWith("io.") && trimmed.contains("."))
        return if (isLikelyWeb && !trimmed.startsWith("androidapp:")) {
            matchItemsAgainstDestination(items, trimmed, null)
        } else {
            matchItemsAgainstDestination(items, null, trimmed)
        }
    }

    fun findPasskeyByCredentialId(credentialId: String): AutofillItem? {
        val targetNorm = normalizeCredentialId(credentialId)
        return cachedItems.firstOrNull {
            it.isPasskey && (
                it.id == credentialId ||
                (!it.passkeyCredentialId.isNullOrBlank() && normalizeCredentialId(it.passkeyCredentialId) == targetNorm)
            )
        }
    }

    fun findPasskeyInStorage(context: Context, credentialId: String): AutofillItem? {
        if (credentialId.isBlank()) return null
        val targetNorm = normalizeCredentialId(credentialId)
        val items = getStoredItems(context)
        return items.firstOrNull { item ->
            item.isPasskey && (
                item.id == credentialId ||
                (!item.passkeyCredentialId.isNullOrBlank() && normalizeCredentialId(item.passkeyCredentialId) == targetNorm)
            )
        }
    }

    fun updatePasskeySignCount(credentialId: String, newCount: Long, context: Context? = null) {
        val currentItems = if (context != null) getStoredItems(context).toMutableList() else cachedItems.toMutableList()
        val targetNorm = normalizeCredentialId(credentialId)
        val index = currentItems.indexOfFirst {
            it.id == credentialId || (!it.passkeyCredentialId.isNullOrBlank() && normalizeCredentialId(it.passkeyCredentialId) == targetNorm)
        }
        if (index != -1) {
            val item = currentItems[index]
            val updated = item.copy(passkeySignCount = newCount)
            currentItems[index] = updated
            cachedItems = currentItems

            if (context != null) {
                try {
                    val raw = serializeToJson(currentItems)
                    getPrefs(context).edit().putString(KEY_CREDENTIALS, raw).apply()
                } catch (e: Exception) {
                    Log.e(TAG, "Failed to persist updated signCount", e)
                }
            }
        }
    }

    fun addOrUpdatePasskey(newItem: AutofillItem, context: Context) {
        val currentItems = getStoredItems(context).toMutableList()
        val newNorm = normalizeCredentialId(newItem.passkeyCredentialId)
        val index = currentItems.indexOfFirst {
            it.id == newItem.id ||
            (!newItem.passkeyCredentialId.isNullOrBlank() && !it.passkeyCredentialId.isNullOrBlank() && normalizeCredentialId(it.passkeyCredentialId) == newNorm)
        }
        if (index != -1) {
            currentItems[index] = newItem
        } else {
            currentItems.add(newItem)
        }
        cachedItems = currentItems
        try {
            val raw = serializeToJson(currentItems)
            getPrefs(context).edit().putString(KEY_CREDENTIALS, raw).apply()
            Log.d(TAG, "Successfully added/updated passkey in AutofillCredentialStore for ${newItem.username} on ${newItem.passkeyRpId}")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to persist new passkey", e)
        }

        // Also queue into pending passkeys store so React Native sync engine can ingest & encrypt it
        savePendingPasskey(newItem, context)
    }

    private fun readOwnerQueueMap(
        cachePrefs: SharedPreferences,
        pendingPrefs: SharedPreferences,
        mapKey: String,
        legacyListKey: String,
        legacyOwnerKey: String?
    ): JSONObject {
        val rawMap = pendingPrefs.getString(mapKey, null) ?: cachePrefs.getString(mapKey, null)
        val queues = if (!rawMap.isNullOrBlank()) {
            try { JSONObject(rawMap) } catch (_: Exception) { JSONObject() }
        } else {
            JSONObject()
        }

        val legacyRaw = cachePrefs.getString(legacyListKey, null)
        if (!legacyRaw.isNullOrBlank()) {
            val fallbackOwner = if (legacyOwnerKey != null) {
                (cachePrefs.getString(legacyOwnerKey, "") ?: "").trim()
            } else {
                (cachePrefs.getString(KEY_OWNER_USER_ID, "") ?: "").trim()
            }
            val existingArr = queues.optJSONArray(fallbackOwner) ?: JSONArray()
            val existingItems = if (existingArr.length() > 0) parseJson(existingArr.toString()).toMutableList() else mutableListOf()
            for (legacyItem in parseJson(legacyRaw)) {
                val norm = normalizeCredentialId(legacyItem.passkeyCredentialId)
                val dup = existingItems.any {
                    it.id == legacyItem.id || (!norm.isBlank() && normalizeCredentialId(it.passkeyCredentialId) == norm)
                }
                if (!dup) existingItems.add(legacyItem)
            }
            if (existingItems.isNotEmpty()) {
                queues.put(fallbackOwner, JSONArray(serializeToJson(existingItems)))
            }
        }
        return queues
    }

    private fun resolveActiveOwner(cachePrefs: SharedPreferences, expectedOwnerUserId: String?): String {
        return expectedOwnerUserId?.trim()?.takeIf { it.isNotBlank() }
            ?: cachePrefs.getString(KEY_OWNER_USER_ID, "")?.trim()?.takeIf { it.isNotBlank() }
            ?: ""
    }

    fun savePendingPasskey(item: AutofillItem, context: Context) {
        try {
            val cachePrefs = getPrefs(context)
            val pendingPrefs = getPendingPrefs(context)
            val ownerId = (cachePrefs.getString(KEY_OWNER_USER_ID, "") ?: "").trim()
            val queues = readOwnerQueueMap(
                cachePrefs, pendingPrefs, KEY_PENDING_PASSKEYS_BY_OWNER, KEY_PENDING_PASSKEYS, KEY_PENDING_PASSKEYS_OWNER
            )
            val ownerArr = queues.optJSONArray(ownerId)
            val pending = if (ownerArr != null && ownerArr.length() > 0) {
                parseJson(ownerArr.toString()).toMutableList()
            } else {
                mutableListOf()
            }

            val targetNorm = normalizeCredentialId(item.passkeyCredentialId)
            val idx = pending.indexOfFirst {
                it.id == item.id || (!it.passkeyCredentialId.isNullOrBlank() && normalizeCredentialId(it.passkeyCredentialId) == targetNorm)
            }
            if (idx != -1) {
                pending[idx] = item
            } else {
                pending.add(item)
            }

            queues.put(ownerId, JSONArray(serializeToJson(pending)))
            val committed = pendingPrefs.edit().putString(KEY_PENDING_PASSKEYS_BY_OWNER, queues.toString()).commit()
            if (!committed) {
                Log.w(TAG, "Failed to commit pending passkey queue for owner='$ownerId'; retaining source entries")
                return
            }
            cachePrefs.edit()
                .remove(KEY_PENDING_PASSKEYS)
                .remove(KEY_PENDING_PASSKEYS_OWNER)
                .remove(KEY_PENDING_PASSKEYS_BY_OWNER)
                .commit()
            Log.d(TAG, "Queued pending passkey for owner='$ownerId': ${item.username} (${item.passkeyRpId})")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to queue pending passkey", e)
        }
    }

    fun getPendingPasskeys(context: Context, expectedOwnerUserId: String? = null): List<AutofillItem> {
        return try {
            val cachePrefs = getPrefs(context)
            val pendingPrefs = getPendingPrefs(context)
            val activeOwner = resolveActiveOwner(cachePrefs, expectedOwnerUserId)
            if (activeOwner.isBlank()) {
                return emptyList()
            }
            val queues = readOwnerQueueMap(
                cachePrefs, pendingPrefs, KEY_PENDING_PASSKEYS_BY_OWNER, KEY_PENDING_PASSKEYS, KEY_PENDING_PASSKEYS_OWNER
            )
            val ownerArr = queues.optJSONArray(activeOwner)
            if (ownerArr != null && ownerArr.length() > 0) parseJson(ownerArr.toString()) else emptyList()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to get pending passkeys", e)
            emptyList()
        }
    }

    fun acknowledgePendingPasskeys(ids: List<String>, context: Context, expectedOwnerUserId: String? = null) {
        try {
            val cachePrefs = getPrefs(context)
            val pendingPrefs = getPendingPrefs(context)
            val activeOwner = resolveActiveOwner(cachePrefs, expectedOwnerUserId)
            if (activeOwner.isBlank()) return

            val queues = readOwnerQueueMap(
                cachePrefs, pendingPrefs, KEY_PENDING_PASSKEYS_BY_OWNER, KEY_PENDING_PASSKEYS, KEY_PENDING_PASSKEYS_OWNER
            )
            val ownerArr = queues.optJSONArray(activeOwner) ?: return
            val pending = if (ownerArr.length() > 0) parseJson(ownerArr.toString()).toMutableList() else return
            val idSet = ids.toSet()
            val remaining = pending.filterNot { idSet.contains(it.id) || idSet.contains(it.passkeyCredentialId) }

            if (remaining.isEmpty()) {
                queues.remove(activeOwner)
            } else {
                queues.put(activeOwner, JSONArray(serializeToJson(remaining)))
            }

            val pEditor = pendingPrefs.edit()
            if (queues.length() == 0) {
                pEditor.remove(KEY_PENDING_PASSKEYS_BY_OWNER)
            } else {
                pEditor.putString(KEY_PENDING_PASSKEYS_BY_OWNER, queues.toString())
            }
            if (!pEditor.commit()) {
                Log.w(TAG, "Failed to commit acknowledged passkey queue for owner='$activeOwner'; retaining source entries")
                return
            }

            cachePrefs.edit()
                .remove(KEY_PENDING_PASSKEYS)
                .remove(KEY_PENDING_PASSKEYS_OWNER)
                .remove(KEY_PENDING_PASSKEYS_BY_OWNER)
                .commit()
            Log.d(TAG, "Acknowledged ${ids.size} pending passkey(s) for owner='$activeOwner', ${remaining.size} remaining")
        } catch (e: Exception) {
            Log.e(TAG, "Failed to acknowledge pending passkeys", e)
        }
    }

    fun savePendingLogin(item: AutofillItem, context: Context): Boolean {
        return try {
            val cachePrefs = getPrefs(context)
            val ownerId = (cachePrefs.getString(KEY_OWNER_USER_ID, "") ?: "").trim()
            if (isVaultLocked() || ownerId.isBlank()) {
                Log.w(TAG, "Refusing to capture pending login without an unlocked owning vault session")
                return false
            }

            val pendingPrefs = getPendingPrefs(context)
            val queues = readOwnerQueueMap(
                cachePrefs, pendingPrefs, KEY_PENDING_LOGINS_BY_OWNER, KEY_PENDING_LOGINS, null
            )
            val ownerArr = queues.optJSONArray(ownerId)
            val pending = if (ownerArr != null && ownerArr.length() > 0) {
                parseJson(ownerArr.toString()).toMutableList()
            } else {
                mutableListOf()
            }

            val idx = pending.indexOfFirst {
                (it.domain ?: "").equals(item.domain ?: "", ignoreCase = true) &&
                it.username == item.username
            }
            if (idx != -1) {
                pending[idx] = item
            } else {
                pending.add(item)
            }
            queues.put(ownerId, JSONArray(serializeToJson(pending)))
            val savedPending = pendingPrefs.edit().putString(KEY_PENDING_LOGINS_BY_OWNER, queues.toString()).commit()
            if (!savedPending) {
                Log.e(TAG, "Failed to commit pending login to EncryptedSharedPreferences")
                return false
            }
            cachePrefs.edit().remove(KEY_PENDING_LOGINS).commit()

            // Also make available in active cache immediately when unlocked
            val mutable = cachedItems.toMutableList()
            val cacheIdx = mutable.indexOfFirst {
                (it.domain ?: "").equals(item.domain ?: "", ignoreCase = true) &&
                it.username == item.username
            }
            if (cacheIdx != -1) {
                mutable[cacheIdx] = mutable[cacheIdx].copy(password = item.password)
            } else {
                mutable.add(item)
            }
            cachedItems = mutable
            cachePrefs.edit().putString(KEY_CREDENTIALS, serializeToJson(mutable)).commit()
            Log.d(TAG, "Queued pending login for owner='$ownerId': ${item.username} on ${item.domain}")
            true
        } catch (e: Exception) {
            Log.e(TAG, "Failed to queue pending login", e)
            false
        }
    }

    fun getPendingLogins(context: Context, expectedOwnerUserId: String? = null): List<AutofillItem> {
        return try {
            val cachePrefs = getPrefs(context)
            val pendingPrefs = getPendingPrefs(context)
            val activeOwner = resolveActiveOwner(cachePrefs, expectedOwnerUserId)
            if (activeOwner.isBlank()) {
                return emptyList()
            }
            val queues = readOwnerQueueMap(
                cachePrefs, pendingPrefs, KEY_PENDING_LOGINS_BY_OWNER, KEY_PENDING_LOGINS, null
            )
            val ownerArr = queues.optJSONArray(activeOwner)
            if (ownerArr != null && ownerArr.length() > 0) parseJson(ownerArr.toString()) else emptyList()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to get pending logins", e)
            emptyList()
        }
    }

    fun acknowledgePendingLogins(ids: List<String>, context: Context, expectedOwnerUserId: String? = null) {
        try {
            val cachePrefs = getPrefs(context)
            val pendingPrefs = getPendingPrefs(context)
            val activeOwner = resolveActiveOwner(cachePrefs, expectedOwnerUserId)
            if (activeOwner.isBlank()) return

            val queues = readOwnerQueueMap(
                cachePrefs, pendingPrefs, KEY_PENDING_LOGINS_BY_OWNER, KEY_PENDING_LOGINS, null
            )
            val ownerArr = queues.optJSONArray(activeOwner) ?: return
            val pending = if (ownerArr.length() > 0) parseJson(ownerArr.toString()).toMutableList() else return
            val idSet = ids.toSet()
            val remaining = pending.filterNot { idSet.contains(it.id) }
            if (remaining.isEmpty()) {
                queues.remove(activeOwner)
            } else {
                queues.put(activeOwner, JSONArray(serializeToJson(remaining)))
            }
            val editor = pendingPrefs.edit()
            if (queues.length() == 0) {
                editor.remove(KEY_PENDING_LOGINS_BY_OWNER)
            } else {
                editor.putString(KEY_PENDING_LOGINS_BY_OWNER, queues.toString())
            }
            if (!editor.commit()) {
                Log.w(TAG, "Failed to commit acknowledged login queue for owner='$activeOwner'; retaining source entries")
                return
            }
            cachePrefs.edit().remove(KEY_PENDING_LOGINS).commit()
        } catch (e: Exception) {
            Log.e(TAG, "Failed to acknowledge pending logins", e)
        }
    }

    private fun serializeToJson(items: List<AutofillItem>): String {
        val array = JSONArray()
        for (item in items) {
            val obj = JSONObject().apply {
                put("id", item.id)
                put("name", item.name)
                if (!item.domain.isNullOrBlank()) put("domain", item.domain)
                put("username", item.username)
                put("password", item.password)
                put("urls", JSONArray(item.urls))
                put("isPasskey", item.isPasskey)
                if (!item.passkeyRpId.isNullOrBlank()) put("passkeyRpId", item.passkeyRpId)
                if (!item.passkeyCredentialId.isNullOrBlank()) put("passkeyCredentialId", item.passkeyCredentialId)
                if (!item.passkeyUserHandle.isNullOrBlank()) put("passkeyUserHandle", item.passkeyUserHandle)
                if (!item.passkeyPrivateKey.isNullOrBlank()) put("passkeyPrivateKey", item.passkeyPrivateKey)
                put("passkeySignCount", item.passkeySignCount)
                put("passkeyTransports", JSONArray(item.passkeyTransports))
            }
            array.put(obj)
        }
        return array.toString()
    }

    private fun parseJson(jsonString: String): List<AutofillItem> {
        val list = mutableListOf<AutofillItem>()
        val array = JSONArray(jsonString)
        for (i in 0 until array.length()) {
            val obj = array.getJSONObject(i)
            val id = obj.optString("id", "item_$i")
            val name = obj.optString("name", "Account")
            val domain = obj.optString("domain", "").takeIf { it.isNotBlank() }
            val username = obj.optString("username", "")
            val password = obj.optString("password", "")

            val urlsList = mutableListOf<String>()
            val urlsArr = obj.optJSONArray("urls")
            if (urlsArr != null) {
                for (j in 0 until urlsArr.length()) {
                    val u = urlsArr.optString(j)
                    if (!u.isNullOrBlank()) urlsList.add(u)
                }
            }

            val isPasskey = obj.optBoolean("isPasskey", false) || obj.optString("passkeyCredentialId").isNotBlank()
            val passkeyRpId = obj.optString("passkeyRpId", "").takeIf { it.isNotBlank() } ?: domain
            val passkeyCredentialId = obj.optString("passkeyCredentialId", "").takeIf { it.isNotBlank() }
            val passkeyUserHandle = obj.optString("passkeyUserHandle", "").takeIf { it.isNotBlank() }
            val passkeyPrivateKey = obj.optString("passkeyPrivateKey", "").takeIf { it.isNotBlank() }
            val passkeySignCount = obj.optLong("passkeySignCount", 0L)

            val transportsList = mutableListOf<String>()
            val transportsArr = obj.optJSONArray("passkeyTransports")
            if (transportsArr != null) {
                for (j in 0 until transportsArr.length()) {
                    val t = transportsArr.optString(j)
                    if (!t.isNullOrBlank()) transportsList.add(t)
                }
            }

            if (username.isNotEmpty() || password.isNotEmpty() || isPasskey) {
                list.add(
                    AutofillItem(
                        id = id,
                        name = name,
                        domain = domain,
                        username = username,
                        password = password,
                        urls = urlsList,
                        isPasskey = isPasskey,
                        passkeyRpId = passkeyRpId,
                        passkeyCredentialId = passkeyCredentialId,
                        passkeyUserHandle = passkeyUserHandle,
                        passkeyPrivateKey = passkeyPrivateKey,
                        passkeySignCount = passkeySignCount,
                        passkeyTransports = transportsList
                    )
                )
            }
        }
        return list
    }

    private fun migrateAndWipeLegacyPlaintextPrefs(context: Context) {
        try {
            val appCtx = context.applicationContext
            val legacyPrefs = appCtx.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE)
            val legacyPending = legacyPrefs.getString(KEY_PENDING_PASSKEYS, null)
            val legacyCredentials = legacyPrefs.getString(KEY_CREDENTIALS, null)
            val hasLegacyTimeout = legacyPrefs.contains(KEY_TIMEOUT_MS)

            if (!legacyPending.isNullOrBlank() || !legacyCredentials.isNullOrBlank() || hasLegacyTimeout) {
                val encPrefs = getPrefs(appCtx)
                val editor = encPrefs.edit()

                if (!legacyPending.isNullOrBlank()) {
                    val existingPending = encPrefs.getString(KEY_PENDING_PASSKEYS, null)
                        ?.takeIf { it.isNotBlank() }?.let { parseJson(it) } ?: emptyList()
                    val mergedPending = existingPending.toMutableList()
                    for (legacyItem in parseJson(legacyPending)) {
                        val normCredId = normalizeCredentialId(legacyItem.passkeyCredentialId)
                        val exists = mergedPending.any {
                            it.id == legacyItem.id ||
                                (!normCredId.isNullOrBlank() && normalizeCredentialId(it.passkeyCredentialId) == normCredId)
                        }
                        if (!exists) {
                            mergedPending.add(legacyItem)
                        }
                    }
                    editor.putString(KEY_PENDING_PASSKEYS, serializeToJson(mergedPending))
                }

                if (!legacyCredentials.isNullOrBlank() && encPrefs.getString(KEY_CREDENTIALS, null).isNullOrBlank()) {
                    editor.putString(KEY_CREDENTIALS, legacyCredentials)
                }

                if (hasLegacyTimeout && !encPrefs.contains(KEY_TIMEOUT_MS)) {
                    editor.putLong(KEY_TIMEOUT_MS, legacyPrefs.getLong(KEY_TIMEOUT_MS, DEFAULT_TIMEOUT_MS))
                }

                if (!editor.commit()) {
                    Log.w(TAG, "Legacy plaintext autofill migration commit failed; retaining legacy file for retry")
                    return
                }
            }

            wipeLegacyPlaintextPrefs(appCtx)
        } catch (e: Exception) {
            Log.w(TAG, "Legacy plaintext autofill migration failed", e)
        }
    }

    private fun wipeLegacyPlaintextPrefs(context: Context) {
        try {
            val appCtx = context.applicationContext
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                appCtx.deleteSharedPreferences(LEGACY_PREFS_NAME)
            } else {
                appCtx.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE).edit().clear().commit()
            }
        } catch (_: Exception) {}
    }

    private fun getPendingPrefs(context: Context): SharedPreferences {
        cachedPendingPrefs?.let { return it }
        synchronized(this) {
            cachedPendingPrefs?.let { return it }
            val appCtx = context.applicationContext
            val masterKey = MasterKey.Builder(appCtx)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            return EncryptedSharedPreferences.create(
                appCtx,
                PENDING_QUEUES_PREFS_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            ).also { cachedPendingPrefs = it }
        }
    }

    private fun getPrefs(context: Context): SharedPreferences {
        cachedEncryptedPrefs?.let { return it }
        synchronized(this) {
            cachedEncryptedPrefs?.let { return it }
            val appCtx = context.applicationContext
            return try {
                val masterKey = MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()
                EncryptedSharedPreferences.create(
                    appCtx,
                    PREFS_NAME,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                ).also { cachedEncryptedPrefs = it }
            } catch (e: GeneralSecurityException) {
                Log.w(TAG, "Keystore key invalidated or unreadable, resetting corrupted encrypted store", e)
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                    appCtx.deleteSharedPreferences(PREFS_NAME)
                }
                val masterKey = MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()
                EncryptedSharedPreferences.create(
                    appCtx,
                    PREFS_NAME,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                ).also { cachedEncryptedPrefs = it }
            } catch (e: Exception) {
                Log.w(TAG, "EncryptedSharedPreferences initialization failed, resetting corrupted cache", e)
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.N) {
                    appCtx.deleteSharedPreferences(PREFS_NAME)
                }
                val masterKey = MasterKey.Builder(appCtx)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()
                EncryptedSharedPreferences.create(
                    appCtx,
                    PREFS_NAME,
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                ).also { cachedEncryptedPrefs = it }
            }
        }
    }
}
