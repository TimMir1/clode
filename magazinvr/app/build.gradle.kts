plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }
android {
    namespace = "com.mirapapa.magazinvr"
    compileSdk = 34
    defaultConfig { applicationId = "com.mirapapa.magazinvr"; minSdk = 24; targetSdk = 34; versionCode = 8; versionName = "3.6" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
