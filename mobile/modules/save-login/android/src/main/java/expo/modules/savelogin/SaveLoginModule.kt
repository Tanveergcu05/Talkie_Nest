package expo.modules.savelogin

import androidx.credentials.CreatePasswordRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetPasswordOption
import androidx.credentials.PasswordCredential
import androidx.credentials.exceptions.CreateCredentialException
import androidx.credentials.exceptions.GetCredentialException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Android's own "Save password?" and "Use saved password" sheets (Google Password Manager). */
class SaveLoginModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SaveLogin")

    /** False when the person says no, or when the phone has no password manager. */
    AsyncFunction("save") Coroutine { id: String, password: String ->
      val activity = appContext.currentActivity ?: return@Coroutine false
      try {
        CredentialManager.create(activity).createCredential(activity, CreatePasswordRequest(id, password))
        true
      } catch (_: CreateCredentialException) {
        false
      }
    }

    /** Null when nothing is saved or the person closes the sheet. */
    AsyncFunction("pick") Coroutine { ->
      val activity = appContext.currentActivity ?: return@Coroutine null
      try {
        val request = GetCredentialRequest(listOf(GetPasswordOption()))
        val saved = CredentialManager.create(activity).getCredential(activity, request).credential
        (saved as? PasswordCredential)?.let { mapOf("id" to it.id, "password" to it.password) }
      } catch (_: GetCredentialException) {
        null
      }
    }
  }
}
