plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "com.mirapapa.notepad"
    compileSdk = 34
    defaultConfig { applicationId = "com.mirapapa.notepad"; minSdk = 24; targetSdk = 34; versionCode = 5; versionName = "1.4" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
