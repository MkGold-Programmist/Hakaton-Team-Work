plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Site address the app opens. Change with: ./gradlew assembleDebug -PsiteUrl=https://your-site
val siteUrl = (findProperty("siteUrl") as String?) ?: "https://cyberguardtj.vercel.app"

android {
    namespace = "tj.cyberguard.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "tj.cyberguard.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "SITE_URL", "\"$siteUrl\"")
    }
    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")          // camera QR scanner, no permission needed
    implementation("com.google.android.gms:play-services-mlkit-barcode-scanning:18.3.1") // QR inside a picked photo
}
