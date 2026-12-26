package com.vaultr.mobile.autofill

import android.app.assist.AssistStructure
import android.service.autofill.FillContext
import android.text.InputType
import android.util.Log
import android.view.View
import android.view.autofill.AutofillId

data class ParsedStructure(
    val webDomain: String?,
    val packageName: String?,
    val usernameId: AutofillId?,
    val passwordId: AutofillId?,
    val currentFocusedId: AutofillId?,
    val fields: List<AutofillFieldInfo>,
    val hasCredentialsForm: Boolean
)

data class AutofillFieldInfo(
    val id: AutofillId,
    val isUsername: Boolean,
    val isPassword: Boolean,
    val hint: String?,
    val resourceId: String?
)

data class SavedCredentials(
    val webDomain: String?,
    val packageName: String?,
    val username: String?,
    val password: String?,
    val hasDomainConflict: Boolean = false
)

object StructureParser {
    private const val TAG = "VaultrStructureParser"

    fun parse(structure: AssistStructure): ParsedStructure {
        var detectedDomain: String? = null
        var packageName: String? = null
        var usernameId: AutofillId? = null
        var passwordId: AutofillId? = null
        var currentFocusedId: AutofillId? = null
        val fields = mutableListOf<AutofillFieldInfo>()

        val nodeCount = structure.windowNodeCount
        for (i in 0 until nodeCount) {
            val windowNode = structure.getWindowNodeAt(i)
            val rootNode = windowNode.rootViewNode

            if (packageName == null && structure.activityComponent != null) {
                packageName = structure.activityComponent.packageName
            }

            traverseNode(rootNode) { node ->
                if (node.isFocused) {
                    currentFocusedId = node.autofillId
                }

                // 1. Extract Web Domain from WebView / Browser nodes
                val nodeDomain = node.webDomain
                if (!nodeDomain.isNullOrBlank() && detectedDomain == null) {
                    detectedDomain = nodeDomain
                    Log.d(TAG, "Detected web domain from node: $nodeDomain")
                }

                // Check HTML attributes if available
                if (node.htmlInfo != null && detectedDomain == null) {
                    val tag = node.htmlInfo?.tag
                    if (tag.equals("form", ignoreCase = true) || tag.equals("input", ignoreCase = true)) {
                        node.htmlInfo?.attributes?.forEach { attr ->
                            if (attr.first.equals("action", ignoreCase = true) || attr.first.equals("origin", ignoreCase = true)) {
                                val d = AutofillCredentialStore.normalizeDomain(attr.second)
                                if (d.isNotEmpty() && !d.startsWith("/")) {
                                    detectedDomain = d
                                }
                            }
                        }
                    }
                }

                // 2. Classify Input Fields
                val autofillId = node.autofillId ?: return@traverseNode

                // Explicitly skip search inputs, message composers, URL bars
                if (isExcludedField(node)) {
                    return@traverseNode
                }

                val isEditable = (node.className?.contains("EditText", ignoreCase = true) == true) ||
                        (node.autofillType == View.AUTOFILL_TYPE_TEXT) ||
                        (node.htmlInfo?.tag.equals("input", ignoreCase = true))

                if (isEditable) {
                    val isPass = isPasswordField(node)
                    val isUser = if (isPass) false else isUsernameField(node)

                    if (isUser || isPass) {
                        val fieldInfo = AutofillFieldInfo(
                            id = autofillId,
                            isUsername = isUser,
                            isPassword = isPass,
                            hint = node.hint,
                            resourceId = node.idEntry
                        )
                        fields.add(fieldInfo)

                        if (isUser && usernameId == null) {
                            usernameId = autofillId
                        }
                        if (isPass && passwordId == null) {
                            passwordId = autofillId
                        }
                    }
                }
            }
        }

        // A genuine credential form MUST have at least a password field OR an explicit username field in context
        val hasCredentialsForm = passwordId != null || (usernameId != null && fields.size >= 1)

        return ParsedStructure(
            webDomain = detectedDomain,
            packageName = packageName,
            usernameId = usernameId,
            passwordId = passwordId,
            currentFocusedId = currentFocusedId,
            fields = fields,
            hasCredentialsForm = hasCredentialsForm
        )
    }

    /** Extracts user-entered username/password values from an AssistStructure during Autofill SaveRequest. */
    fun parseForSave(structure: AssistStructure): SavedCredentials {
        return parseForSaveStructures(listOf(structure))
    }

    /** Extracts user-entered username/password across FillContexts while enforcing single-origin integrity. */
    fun parseForSave(contexts: List<FillContext>): SavedCredentials {
        if (contexts.isEmpty()) {
            return SavedCredentials(null, null, null, null, hasDomainConflict = false)
        }
        return parseForSaveStructures(contexts.map { it.structure })
    }

    private data class CapturedSaveCandidate(
        val webDomain: String?,
        val packageName: String?,
        val username: String?,
        val password: String?,
        val hasNewPassword: Boolean,
        val hasDomainConflict: Boolean
    )

    private fun parseForSaveStructures(structures: List<AssistStructure>): SavedCredentials {
        val perContext = mutableListOf<CapturedSaveCandidate>()

        for (structure in structures) {
            val distinctStructureDomains = linkedSetOf<String>()
            val pkg = structure.activityComponent?.packageName
            var detectedDomain: String? = null
            var password: String? = null
            var passwordDomain: String? = null
            var sawNewPassword = false
            val usernameCandidates = mutableListOf<Pair<String, String?>>()

            val nodeCount = structure.windowNodeCount
            for (i in 0 until nodeCount) {
                val windowNode = structure.getWindowNodeAt(i)
                traverseNodeWithDomain(windowNode.rootViewNode, null) { node, inheritedDomain ->
                    val rawNodeDomain = node.webDomain?.takeIf { it.isNotBlank() }
                        ?.let { AutofillCredentialStore.normalizeDomain(it) }
                        ?.takeIf { it.isNotBlank() }

                    var effectiveDomain = rawNodeDomain ?: inheritedDomain
                    if (rawNodeDomain != null) {
                        distinctStructureDomains.add(rawNodeDomain)
                        if (detectedDomain == null) detectedDomain = rawNodeDomain
                    }

                    if (effectiveDomain == null && node.htmlInfo != null) {
                        val tag = node.htmlInfo?.tag
                        if (tag.equals("form", ignoreCase = true) || tag.equals("input", ignoreCase = true)) {
                            node.htmlInfo?.attributes?.forEach { attr ->
                                if (attr.first.equals("action", ignoreCase = true) || attr.first.equals("origin", ignoreCase = true)) {
                                    val d = AutofillCredentialStore.normalizeDomain(attr.second)
                                    if (d.isNotEmpty() && !d.startsWith("/") && !d.contains(" ")) {
                                        effectiveDomain = d
                                        if (detectedDomain == null) detectedDomain = d
                                    }
                                }
                            }
                        }
                    }

                    if (isExcludedField(node)) return@traverseNodeWithDomain effectiveDomain

                    val isEditable = (node.className?.contains("EditText", ignoreCase = true) == true) ||
                        (node.autofillType == View.AUTOFILL_TYPE_TEXT) ||
                        (node.htmlInfo?.tag.equals("input", ignoreCase = true))

                    if (!isEditable) return@traverseNodeWithDomain effectiveDomain

                    val value = node.autofillValue?.let { if (it.isText) it.textValue?.toString() else null }
                        ?: node.text?.toString()
                    if (value.isNullOrBlank()) return@traverseNodeWithDomain effectiveDomain

                    if (isPasswordField(node)) {
                        val isNewPass = hasNewPasswordHint(node)
                        if (isNewPass || (!sawNewPassword && password == null)) {
                            password = value
                            passwordDomain = effectiveDomain
                            if (isNewPass) sawNewPassword = true
                        }
                    } else if (isUsernameField(node)) {
                        usernameCandidates.add(value.trim() to effectiveDomain)
                    }

                    effectiveDomain
                }
            }

            if (distinctStructureDomains.size > 1) {
                return SavedCredentials(
                    webDomain = null,
                    packageName = pkg,
                    username = null,
                    password = null,
                    hasDomainConflict = true
                )
            }

            val resolvedDomain = passwordDomain ?: detectedDomain
            val matchingUsername = usernameCandidates.firstOrNull { (_, uDomain) ->
                resolvedDomain == null || uDomain == null || uDomain.equals(resolvedDomain, ignoreCase = true)
            }?.first

            perContext.add(
                CapturedSaveCandidate(
                    webDomain = resolvedDomain,
                    packageName = pkg,
                    username = matchingUsername,
                    password = password,
                    hasNewPassword = sawNewPassword,
                    hasDomainConflict = false
                )
            )
        }

        // Prefer the latest FillContext holding a password (prefer explicit newPassword across contexts if present)
        val passContext = perContext.lastOrNull { it.hasNewPassword && !it.password.isNullOrBlank() }
            ?: perContext.lastOrNull { !it.password.isNullOrBlank() }
            ?: perContext.lastOrNull()

        if (passContext == null) {
            return SavedCredentials(null, null, null, null, hasDomainConflict = false)
        }

        val targetDomain = passContext.webDomain
        val targetPkg = passContext.packageName
        var finalUsername = passContext.username

        // Multi-step login flow (screen 1 username -> screen 2 password): pull username only from same-destination context
        if (finalUsername.isNullOrBlank()) {
            finalUsername = perContext.asReversed().firstNotNullOfOrNull { ctx ->
                val sameWeb = targetDomain != null && ctx.webDomain != null && targetDomain.equals(ctx.webDomain, ignoreCase = true)
                val sameNative = targetDomain == null && ctx.webDomain == null && !targetPkg.isNullOrBlank() && targetPkg == ctx.packageName
                if (sameWeb || sameNative) ctx.username?.takeIf { it.isNotBlank() } else null
            }
        }

        return SavedCredentials(
            webDomain = targetDomain,
            packageName = targetPkg,
            username = finalUsername,
            password = passContext.password,
            hasDomainConflict = false
        )
    }

    private fun traverseNodeWithDomain(
        node: AssistStructure.ViewNode?,
        inheritedDomain: String?,
        visitor: (AssistStructure.ViewNode, String?) -> String?
    ) {
        if (node == null) return
        val nextDomain = visitor(node, inheritedDomain)
        val childCount = node.childCount
        for (i in 0 until childCount) {
            traverseNodeWithDomain(node.getChildAt(i), nextDomain, visitor)
        }
    }

    private fun hasNewPasswordHint(node: AssistStructure.ViewNode): Boolean {
        val hints = node.autofillHints ?: return false
        return hints.any { it.equals("newPassword", ignoreCase = true) }
    }

    private fun traverseNode(node: AssistStructure.ViewNode?, callback: (AssistStructure.ViewNode) -> Unit) {
        if (node == null) return
        callback(node)
        val childCount = node.childCount
        for (i in 0 until childCount) {
            traverseNode(node.getChildAt(i), callback)
        }
    }

    /**
     * Filters out non-credential inputs like search bars, URL address bars, chat composers, and comments.
     */
    private fun isExcludedField(node: AssistStructure.ViewNode): Boolean {
        val className = node.className?.lowercase() ?: ""
        if (className.contains("searchview") || className.contains("searchedittext")) {
            return true
        }

        val idEntry = node.idEntry?.lowercase() ?: ""
        if (idEntry.contains("search") || idEntry.contains("query") || idEntry.contains("filter") ||
            idEntry.contains("find") || idEntry.contains("url_bar") || idEntry.contains("location_bar") ||
            idEntry.contains("omnibox") || idEntry.contains("address_bar") || idEntry.contains("composer") ||
            idEntry.contains("chat_message") || idEntry.contains("comment") || idEntry.contains("status_text")
        ) {
            return true
        }

        val hint = node.hint?.lowercase() ?: ""
        if (hint.contains("search") || hint.contains("find in") || hint.contains("ask anything") ||
            hint.contains("type a message") || hint.contains("write a comment")
        ) {
            return true
        }

        // Check HTML input type
        if (node.htmlInfo?.tag.equals("input", ignoreCase = true)) {
            val htmlType = node.htmlInfo?.attributes?.find { it.first.equals("type", ignoreCase = true) }?.second?.lowercase() ?: ""
            if (htmlType == "search" || htmlType == "hidden" || htmlType == "checkbox" || htmlType == "radio" || htmlType == "submit" || htmlType == "button") {
                return true
            }
        }

        // Check filter input type (exact variation mask so password bit 0x80 never overlaps filter 0xb0)
        val inputType = node.inputType
        if ((inputType and InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT &&
            (inputType and InputType.TYPE_MASK_VARIATION) == InputType.TYPE_TEXT_VARIATION_FILTER) {
            return true
        }

        return false
    }

    private fun isPasswordField(node: AssistStructure.ViewNode): Boolean {
        // Check autofill hints
        val hints = node.autofillHints
        if (hints != null) {
            for (h in hints) {
                if (h.equals(View.AUTOFILL_HINT_PASSWORD, ignoreCase = true) ||
                    h.equals("newPassword", ignoreCase = true) ||
                    h.equals("currentPassword", ignoreCase = true) ||
                    h.equals("password", ignoreCase = true)
                ) {
                    return true
                }
            }
        }

        // Check exact class + variation masks so email/filter bits never overlap password variations
        val inputType = node.inputType
        val inputClass = inputType and InputType.TYPE_MASK_CLASS
        val inputVariation = inputType and InputType.TYPE_MASK_VARIATION
        val isPassType = (inputClass == InputType.TYPE_CLASS_TEXT && (
            inputVariation == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
            inputVariation == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
            inputVariation == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
        )) || (inputClass == InputType.TYPE_CLASS_NUMBER &&
            inputVariation == InputType.TYPE_NUMBER_VARIATION_PASSWORD)

        if (isPassType) return true

        // Check HTML input type
        if (node.htmlInfo?.tag.equals("input", ignoreCase = true)) {
            val htmlType = node.htmlInfo?.attributes?.find { it.first.equals("type", ignoreCase = true) }?.second
            if (htmlType.equals("password", ignoreCase = true)) return true
        }

        // Check idEntry or hint text
        val idEntry = node.idEntry?.lowercase() ?: ""
        val hint = node.hint?.lowercase() ?: ""
        return idEntry.contains("password") || idEntry.contains("pass") || idEntry.contains("pwd") ||
                hint.contains("password") || hint.contains("pass") || hint.contains("pin")
    }

    private fun isUsernameField(node: AssistStructure.ViewNode): Boolean {
        if (isPasswordField(node) || isExcludedField(node)) return false

        // Check autofill hints
        val hints = node.autofillHints
        if (hints != null) {
            for (h in hints) {
                if (h.equals(View.AUTOFILL_HINT_USERNAME, ignoreCase = true) ||
                    h.equals(View.AUTOFILL_HINT_EMAIL_ADDRESS, ignoreCase = true) ||
                    h.equals(View.AUTOFILL_HINT_PHONE, ignoreCase = true) ||
                    h.equals("username", ignoreCase = true) ||
                    h.equals("email", ignoreCase = true)
                ) {
                    return true
                }
            }
        }

        // Check exact class + variation mask for email username fields
        val inputType = node.inputType
        val inputClass = inputType and InputType.TYPE_MASK_CLASS
        val inputVariation = inputType and InputType.TYPE_MASK_VARIATION
        val isEmailType = inputClass == InputType.TYPE_CLASS_TEXT && (
            inputVariation == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS ||
            inputVariation == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS
        )

        if (isEmailType) return true

        // Check HTML input type
        if (node.htmlInfo?.tag.equals("input", ignoreCase = true)) {
            val htmlType = node.htmlInfo?.attributes?.find { it.first.equals("type", ignoreCase = true) }?.second?.lowercase() ?: ""
            val htmlName = node.htmlInfo?.attributes?.find { it.first.equals("name", ignoreCase = true) }?.second?.lowercase() ?: ""
            val htmlId = node.htmlInfo?.attributes?.find { it.first.equals("id", ignoreCase = true) }?.second?.lowercase() ?: ""

            if (htmlType == "email" || htmlName.contains("user") || htmlName.contains("email") ||
                htmlName.contains("login") || htmlId.contains("user") || htmlId.contains("email")
            ) {
                return true
            }
        }

        // Check idEntry or hint text
        val idEntry = node.idEntry?.lowercase() ?: ""
        val hint = node.hint?.lowercase() ?: ""
        return (idEntry.contains("username") || idEntry.contains("email") || idEntry.contains("login_id") ||
                idEntry.contains("user_name") || idEntry.contains("account_name")) ||
                (hint.contains("username") || hint.contains("email or phone") || hint.contains("user name") ||
                        hint.contains("email address") || hint.contains("sign in with"))
    }
}
